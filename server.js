const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const rooms = require('./server/rooms');
const games = require('./server/games');

const PORT = process.env.PORT || 3000;
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Game catalog for the home page and the room's game picker.
app.get('/api/games', (req, res) => res.json(games.list()));

// Create a room and get its code. The link to share is /r/<code>.
app.post('/api/rooms', (req, res) => {
  const room = rooms.create();
  res.json({ code: room.code });
});

app.get('/api/rooms/:code', (req, res) => {
  const room = rooms.get(req.params.code);
  if (!room) return res.status(404).json({ error: 'Room not found' });
  res.json({ code: room.code, players: room.players.length });
});

app.get('/r/:code', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'room.html'));
});

app.get('/healthz', (req, res) => res.send('ok'));

rooms.attach(io);

server.listen(PORT, () => {
  console.log(`Game Hub running on http://localhost:${PORT}`);
});
