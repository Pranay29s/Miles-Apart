// Starts the real server on a spare port and checks the main HTTP routes.
const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 3000 + Math.floor(Math.random() * 1000) + 1000;
const base = `http://127.0.0.1:${PORT}`;
let server;

test.before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`${base}/healthz`)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server did not start');
});

test.after(() => server && server.kill());

test('health check answers ok', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.strictEqual(await res.text(), 'ok');
});

test('game list includes every game', async () => {
  const games = await (await fetch(`${base}/api/games`)).json();
  for (const id of ['connect4', 'blackjack', 'poker', 'rummy', 'rummy10']) assert.ok(games.some((g) => g.id === id), id);
});

test('creating a room returns a code that can be looked up', async () => {
  const { code } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
  assert.match(code, /^[A-Z2-9]{5}$/);
  const room = await (await fetch(`${base}/api/rooms/${code}`)).json();
  assert.strictEqual(room.code, code);
  assert.strictEqual((await fetch(`${base}/api/rooms/NOPE0`)).status, 404);
});

test('room page and Socket.IO client are served', async () => {
  assert.strictEqual((await fetch(`${base}/r/ABCDE`)).status, 200);
  assert.strictEqual((await fetch(`${base}/socket.io/socket.io.js`)).status, 200);
});
