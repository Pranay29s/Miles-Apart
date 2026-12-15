// Draws playing cards. A card is a string like 'AS', 'TD', '7H'; '??' is face down; 'X1'/'X2' are jokers.
import { el } from './common.js';

const SUITS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RED = new Set(['H', 'D']);

export const rankLabel = (card) => (card[0] === 'T' ? '10' : card[0]);
export const suitSymbol = (card) => SUITS[card[1]] || '';
export const cardName = (card) => (card[0] === 'X' ? 'Joker' : `${rankLabel(card)}${suitSymbol(card)}`);

export function cardEl(card, { joker = false, selected = false, highlight = false, small = false, onClick, title } = {}) {
  const classes = ['pcard'];
  if (small) classes.push('small');
  if (selected) classes.push('selected');
  if (highlight) classes.push('highlight');
  if (onClick) classes.push('clickable');
  let node;
  if (!card || card === '??') {
    node = el('div', { class: [...classes, 'back'].join(' ') });
  } else if (card[0] === 'X') {
    node = el('div', { class: [...classes, 'joker'].join(' '), title: title || 'Joker' },
      el('span', { class: 'corner' }, '★'), el('span', { class: 'pip' }, '🃏'));
  } else {
    if (RED.has(card[1])) classes.push('red');
    if (joker) classes.push('wild');
    node = el('div', { class: classes.join(' '), title: title || (joker ? 'Wild joker' : '') },
      el('span', { class: 'corner' }, rankLabel(card), el('br'), suitSymbol(card)),
      el('span', { class: 'pip' }, suitSymbol(card)),
      joker ? el('span', { class: 'star' }, '★') : null);
  }
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function handEl(cards, opts = {}) {
  return el('div', { class: 'hand' }, cards.map((c) => cardEl(c, opts)));
}
