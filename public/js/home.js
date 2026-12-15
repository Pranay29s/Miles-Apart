import { store, gameCard, emptyGames } from './common.js';

const $ = (id) => document.getElementById(id);
const nameInput = $('name');
const codeInput = $('code');
nameInput.value = store.name;

function showError(msg) {
  $('error').textContent = msg;
  $('error').hidden = !msg;
}

function saveName() {
  const n = nameInput.value.trim();
  if (n) store.name = n;
}

$('create').addEventListener('click', async () => {
  saveName();
  $('create').disabled = true;
  try {
    const res = await fetch('/api/rooms', { method: 'POST' });
    const { code } = await res.json();
    location.href = `/r/${code}`;
  } catch {
    showError('Could not create a room. Is the server running?');
    $('create').disabled = false;
  }
});

codeInput.addEventListener('input', () => {
  codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

$('join').addEventListener('submit', async (e) => {
  e.preventDefault();
  saveName();
  const code = codeInput.value.trim();
  if (!code) return showError('Enter a room code.');
  const res = await fetch(`/api/rooms/${code}`);
  if (!res.ok) return showError('No room with that code.');
  location.href = `/r/${code}`;
});

fetch('/api/games').then((r) => r.json()).then((games) => {
  const box = $('games');
  box.replaceChildren(...(games.length ? games.map((g) => gameCard(g)) : [emptyGames()]));
});
