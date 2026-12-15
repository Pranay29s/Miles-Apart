import { store, el, gameCard, emptyGames } from './common.js';

const $ = (id) => document.getElementById(id);
const code = location.pathname.split('/').pop().toUpperCase();
const inviteUrl = `${location.origin}/r/${code}`;
const socket = io({ autoConnect: false });

let me = store.playerId(code);
let room = null;
let catalog = [];
let current = null; // { id, instance }

$('room-code').textContent = code;
$('invite-link').value = inviteUrl;
document.title = `Room ${code} · Game Hub`;

// ---------- helpers ----------
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 2200);
}

function fatal(text) {
  $('fatal-text').textContent = text;
  $('fatal').hidden = false;
  $('room').hidden = true;
}

async function copyInvite() {
  try {
    await navigator.clipboard.writeText(inviteUrl);
    toast('Invite link copied');
  } catch {
    $('invite-link').select();
    toast('Press Ctrl+C / Cmd+C to copy');
  }
}
$('copy-link').addEventListener('click', copyInvite);
$('copy-link-2').addEventListener('click', copyInvite);
if (navigator.share) {
  $('share').hidden = false;
  $('share').addEventListener('click', () => navigator.share({ title: 'Join my game', url: inviteUrl }).catch(() => {}));
}

const isHost = () => room && room.hostId === me;
const playerName = (id) => room?.players.find((p) => p.id === id)?.name || 'Someone';

function send(event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, (res) => resolve(res || {})));
}

// ---------- joining ----------
function askName() {
  return new Promise((resolve) => {
    $('name-input').value = store.name;
    $('name-dialog').hidden = false;
    $('name-input').focus();
    $('name-form').onsubmit = (e) => {
      e.preventDefault();
      const n = $('name-input').value.trim();
      if (!n) return;
      store.name = n;
      $('name-dialog').hidden = true;
      resolve(n);
    };
  });
}

async function join() {
  const res = await send('room:join', { code, playerId: me, name: store.name });
  if (res.error) return fatal(res.error);
  me = res.playerId;
  store.setPlayerId(code, me);
  $('messages').replaceChildren();
  res.chat.forEach(addMessage);
  $('room').hidden = false;
}

socket.on('connect', () => {
  $('conn').textContent = 'Connected';
  $('conn').className = 'conn ok';
  join();
});
socket.on('disconnect', () => {
  $('conn').textContent = 'Reconnecting…';
  $('conn').className = 'conn bad';
});

// ---------- room state ----------
socket.on('room:update', (r) => {
  room = r;
  renderPlayers();
  renderLobby();
  $('stop-game').hidden = !isHost();
  if (r.game?.result) showResult(r.game.result);
  if (!r.game && current) closeGame();
});

function renderPlayers() {
  $('players').replaceChildren(...room.players.map((p) => el('li', { class: `${p.connected ? '' : 'away'}${p.bot ? ' bot' : ''}` },
    el('span', { class: 'dot' }),
    el('span', {}, p.name),
    p.id === me ? el('span', { class: 'tag' }, 'you') : null,
    p.id === room.hostId ? el('span', { class: 'tag host' }, 'host') : null,
    p.bot ? el('span', { class: 'tag' }, 'bot') : null,
    p.bot && isHost() ? el('button', { class: 'remove-bot', title: `Remove ${p.name}`, onclick: () => removeBot(p.id) }, '×') : null,
  )));
  $('add-bot').hidden = !isHost();
  $('add-bot').disabled = room.players.length >= 8;
  const online = room.players.filter((p) => p.connected).length;
  $('invite').classList.toggle('compact', online > 1);
}

function renderLobby() {
  $('host-note').textContent = isHost()
    ? 'You are the host. Pick a game to start it for everyone. Need more players? Add a bot.'
    : `Waiting for ${playerName(room.hostId)} (host) to pick a game.`;
  const online = room.players.filter((p) => p.connected).length;
  const cards = catalog.map((g) => {
    let reason = null;
    if (!isHost()) reason = 'Only the host can start a game';
    else if (online < g.minPlayers) reason = `Needs at least ${g.minPlayers} players`;
    else if (online > g.maxPlayers) reason = `At most ${g.maxPlayers} players`;
    else if (!g.bots && room.players.some((p) => p.bot && p.connected)) reason = 'Bots cannot play this game yet';
    return gameCard(g, { onClick: startGame, disabledReason: reason });
  });
  $('picker').replaceChildren(...(cards.length ? cards : [emptyGames()]));
}

async function removeBot(botId) {
  const res = await send('bot:remove', { botId });
  if (res.error) toast(res.error);
}

$('add-bot').addEventListener('click', async () => {
  const res = await send('bot:add', {});
  if (res.error) toast(res.error);
});

async function startGame(game) {
  const res = await send('game:start', { gameId: game.id });
  if (res.error) toast(res.error);
}

$('rename').addEventListener('click', async () => {
  const n = await askName();
  socket.emit('player:rename', n);
});

// ---------- games ----------
// Each game has a client module at /js/games/<id>.js that exports
//   mount(root, { me, players, send }) -> { update(state, result), destroy() }
socket.on('game:state', async ({ id, state, result }) => {
  if (!current || current.id !== id) await openGame(id);
  if (!current) return;
  showResult(result);
  current.instance.update?.(state, result);
});

function showResult(result) {
  $('game-result').hidden = !result;
  if (!result) return;
  $('game-result-text').textContent = result.message || 'Game over';
  $('play-again').hidden = !isHost();
  $('play-again-wait').hidden = isHost();
}

$('play-again').addEventListener('click', async () => {
  if (!current) return;
  const res = await send('game:start', { gameId: current.id });
  if (res.error) toast(res.error);
});

async function openGame(id) {
  closeGame();
  const info = catalog.find((g) => g.id === id) || { name: id };
  const mod = await import(`/js/games/${id}.js`);
  $('game-title').textContent = info.name;
  $('lobby').hidden = true;
  $('game').hidden = false;
  $('stop-game').hidden = !isHost();
  const root = $('game-root');
  root.replaceChildren();
  current = {
    id,
    instance: mod.mount(root, {
      me,
      players: room.players,
      send: async (action) => {
        const res = await send('game:action', action);
        if (res.error) toast(res.error);
        return res;
      },
    }),
  };
}

function closeGame() {
  if (current) current.instance.destroy?.();
  current = null;
  $('game-root').replaceChildren();
  $('game').hidden = true;
  $('game-result').hidden = true;
  $('lobby').hidden = false;
}

$('stop-game').addEventListener('click', () => socket.emit('game:stop'));

// ---------- chat ----------
function addMessage(m) {
  const box = $('messages');
  const stick = box.scrollTop + box.clientHeight >= box.scrollHeight - 20;
  box.append(m.system
    ? el('div', { class: 'msg system' }, m.text)
    : el('div', { class: `msg${m.from === me ? ' mine' : ''}` }, el('b', {}, m.name), ' ', m.text));
  if (stick) box.scrollTop = box.scrollHeight;
}
socket.on('chat:message', addMessage);

$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('chat-input');
  if (input.value.trim()) socket.emit('chat:send', input.value);
  input.value = '';
});

// ---------- start ----------
(async () => {
  const exists = await fetch(`/api/rooms/${code}`);
  if (!exists.ok) return fatal('This room does not exist or has expired.');
  catalog = await (await fetch('/api/games')).json();
  if (!store.name) await askName();
  socket.connect();
})();
