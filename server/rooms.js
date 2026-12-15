const crypto = require('crypto');
const games = require('./games');

const MAX_PLAYERS = 8;
const MAX_CHAT = 100;
const ROOM_IDLE_MS = 60 * 60 * 1000; // empty rooms are removed after an hour
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I

const rooms = new Map();

function newCode() {
  let code;
  do {
    code = Array.from(crypto.randomBytes(5), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
  } while (rooms.has(code));
  return code;
}

function create() {
  const room = {
    code: newCode(),
    hostId: null,
    players: [], // { id, name, connected }
    chat: [],
    game: null, // { id, state, result }
    lastActive: Date.now(),
  };
  rooms.set(room.code, room);
  return room;
}

function get(code) {
  return rooms.get(String(code || '').toUpperCase());
}

function cleanName(name) {
  const n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  return n || 'Player';
}

function publicRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    players: room.players.map(({ id, name, connected }) => ({ id, name, connected })),
    game: room.game ? { id: room.game.id, result: room.game.result || null } : null,
  };
}

function attach(io) {
  const sendRoom = (room) => io.to(room.code).emit('room:update', publicRoom(room));

  const sendGame = async (room) => {
    if (!room.game) return;
    const mod = games.get(room.game.id);
    const sockets = await io.in(room.code).fetchSockets();
    for (const s of sockets) {
      const pid = s.data.playerId;
      const view = mod.view ? mod.view(room.game.state, pid) : room.game.state;
      s.emit('game:state', { id: room.game.id, state: view, result: room.game.result || null });
    }
  };

  const system = (room, text) => {
    const msg = { system: true, text, ts: Date.now() };
    room.chat.push(msg);
    if (room.chat.length > MAX_CHAT) room.chat.shift();
    io.to(room.code).emit('chat:message', msg);
  };

  io.on('connection', (socket) => {
    const ctx = () => {
      const room = get(socket.data.code);
      const player = room && room.players.find((p) => p.id === socket.data.playerId);
      return { room, player };
    };

    socket.on('room:join', ({ code, playerId, name } = {}, ack = () => {}) => {
      const room = get(code);
      if (!room) return ack({ error: 'This room does not exist or has expired.' });

      let player = playerId && room.players.find((p) => p.id === playerId);
      if (!player) {
        if (room.players.length >= MAX_PLAYERS) return ack({ error: 'This room is full.' });
        player = { id: crypto.randomUUID(), name: cleanName(name), connected: true };
        room.players.push(player);
        system(room, `${player.name} joined.`);
      } else {
        if (name) player.name = cleanName(name);
        if (!player.connected) system(room, `${player.name} is back.`);
        player.connected = true;
      }
      if (!room.hostId) room.hostId = player.id;
      room.lastActive = Date.now();

      socket.data.code = room.code;
      socket.data.playerId = player.id;
      socket.join(room.code);

      ack({ ok: true, playerId: player.id, chat: room.chat });
      sendRoom(room);
      sendGame(room);
    });

    socket.on('player:rename', (name) => {
      const { room, player } = ctx();
      if (!player) return;
      const old = player.name;
      player.name = cleanName(name);
      if (old !== player.name) system(room, `${old} is now ${player.name}.`);
      sendRoom(room);
    });

    socket.on('chat:send', (text) => {
      const { room, player } = ctx();
      if (!player) return;
      text = String(text || '').trim().slice(0, 500);
      if (!text) return;
      const msg = { from: player.id, name: player.name, text, ts: Date.now() };
      room.chat.push(msg);
      if (room.chat.length > MAX_CHAT) room.chat.shift();
      room.lastActive = Date.now();
      io.to(room.code).emit('chat:message', msg);
    });

    socket.on('game:start', ({ gameId } = {}, ack = () => {}) => {
      const { room, player } = ctx();
      if (!player) return ack({ error: 'Not in a room.' });
      if (room.hostId !== player.id) return ack({ error: 'Only the host can start a game.' });
      const mod = games.get(gameId);
      if (!mod) return ack({ error: 'Unknown game.' });
      const playing = room.players.filter((p) => p.connected);
      if (playing.length < mod.minPlayers) return ack({ error: `${mod.name} needs at least ${mod.minPlayers} players.` });
      if (playing.length > mod.maxPlayers) return ack({ error: `${mod.name} allows at most ${mod.maxPlayers} players.` });
      let order = playing.map(({ id, name }) => ({ id, name }));
      const rematch = room.game && room.game.id === mod.id;
      if (rematch && room.lastOrder) {
        // On a rematch, whoever went second last time goes first this time.
        const prevFirst = room.lastOrder[0];
        if (order.length > 1 && order[0].id === prevFirst) order.push(order.shift());
      }
      room.lastOrder = order.map((p) => p.id);
      room.game = { id: mod.id, state: mod.setup(order), result: null };
      system(room, rematch ? `${player.name} started a rematch.` : `${player.name} started ${mod.name}.`);
      ack({ ok: true });
      sendRoom(room);
      sendGame(room);
    });

    socket.on('game:action', (action, ack = () => {}) => {
      const { room, player } = ctx();
      if (!player || !room.game) return ack({ error: 'No game running.' });
      if (room.game.result) return ack({ error: 'The game is over.' });
      const mod = games.get(room.game.id);
      const out = mod.action(room.game.state, player.id, action) || {};
      if (out.error) return ack({ error: out.error });
      room.game.state = out.state;
      room.game.result = (mod.isOver && mod.isOver(room.game.state)) || null;
      room.lastActive = Date.now();
      ack({ ok: true });
      if (room.game.result) sendRoom(room);
      sendGame(room);
    });

    socket.on('game:stop', () => {
      const { room, player } = ctx();
      if (!player || room.hostId !== player.id || !room.game) return;
      room.game = null;
      system(room, `${player.name} ended the game.`);
      sendRoom(room);
    });

    socket.on('disconnect', async () => {
      const { room, player } = ctx();
      if (!player) return;
      // The same player may have the room open in another tab.
      const still = (await io.in(room.code).fetchSockets()).some((s) => s.data.playerId === player.id);
      if (still) return;
      player.connected = false;
      room.lastActive = Date.now();
      system(room, `${player.name} left.`);
      if (room.hostId === player.id) {
        const next = room.players.find((p) => p.connected);
        if (next) room.hostId = next.id;
      }
      sendRoom(room);
    });
  });

  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms) {
      const anyone = room.players.some((p) => p.connected);
      if (!anyone && now - room.lastActive > ROOM_IDLE_MS) rooms.delete(code);
    }
  }, 5 * 60 * 1000).unref();
}

module.exports = { create, get, attach };
