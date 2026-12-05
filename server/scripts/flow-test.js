// End-to-end check of a group session against a running API.
// Usage: API=http://localhost:4000 node scripts/flow-test.js
import assert from 'node:assert/strict';
import { io } from 'socket.io-client';

const API = process.env.API || 'http://localhost:4000';

async function call(method, path, { token, roomToken, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(roomToken && { 'x-room-token': roomToken }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ...data };
}

const step = (msg) => console.log(`✓ ${msg}`);

const email = `host${Date.now()}@example.test`;
const reg = await call('POST', '/api/auth/register', { body: { name: 'Hana', email, password: 'pickle-pass-1' } });
assert.equal(reg.status, 201, reg.error);
step('register');

const bad = await call('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
assert.equal(bad.status, 401);
const login = await call('POST', '/api/auth/login', { body: { email, password: 'pickle-pass-1' } });
assert.equal(login.status, 200);
const token = login.token;
step('login (and wrong password rejected)');

const prefs = await call('PUT', '/api/users/me/preferences', { token, body: { dietary: ['vegetarian', 'nope'], budget: 2 } });
assert.deepEqual(prefs.user.preferences.dietary, ['vegetarian']);
step('preferences saved and sanitized');

assert.equal((await call('POST', '/api/rooms', { body: { category: 'movies' } })).status, 401);
const created = await call('POST', '/api/rooms', { token, body: { category: 'movies', filters: {} } });
assert.equal(created.status, 201, created.error);
const code = created.room.code;
const host = created.roomToken;
const deck = created.room.options;
assert.ok(deck.length >= 10);
step(`room ${code} created with ${deck.length} cards (${created.room.source})`);

const g1 = await call('POST', `/api/rooms/${code}/join`, { body: { nickname: 'Ravi' } });
const g2 = await call('POST', `/api/rooms/${code}/join`, { body: { nickname: 'ravi' } });
assert.equal(g2.me.nickname, 'ravi 2');
step('two guests joined (duplicate nickname de-duplicated)');

// Live updates over Socket.IO
const sock = io(API, { transports: ['websocket'] });
const states = [];
sock.on('room:state', (s) => states.push(s));
const sub = await sock.timeout(3000).emitWithAck('room:subscribe', { code, token: g1.roomToken });
assert.ok(sub.ok);
step('guest subscribed to live updates');

assert.equal((await call('POST', `/api/rooms/${code}/start`, { roomToken: g1.roomToken })).status, 403);
await call('POST', `/api/rooms/${code}/start`, { roomToken: host });
step('only host can start');

const [a, b, c] = deck.map((o) => o.id);
const swipe = (rt, optionId, value) => call('POST', `/api/rooms/${code}/swipes`, { roomToken: rt, body: { optionId, value } });

// Veto removes a card for everyone; second veto blocked
assert.equal((await swipe(g2.roomToken, a, 'veto')).status, 200);
assert.equal((await swipe(host, a, 'like')).status, 409);
assert.equal((await swipe(g2.roomToken, b, 'veto')).status, 409);
step('veto removes card for everyone, one veto each');

// Undo
await swipe(host, b, 'dislike');
const undone = await call('POST', `/api/rooms/${code}/undo`, { roomToken: host });
assert.equal(undone.me.swipes.length, 0);
step('undo last swipe');

// Unanimous match on c (one Super Like)
await swipe(host, c, 'super');
assert.equal((await swipe(host, b, 'super')).status, 409);
await swipe(g1.roomToken, c, 'like');
const last = await swipe(g2.roomToken, c, 'like');
assert.equal(last.room.status, 'matched');
assert.equal(last.room.winner.optionId, c);
await new Promise((r) => setTimeout(r, 300));
assert.equal(states.at(-1).status, 'matched');
step('unanimous match broadcast in real time');

// Privacy: public state never includes individual swipes
assert.ok(!JSON.stringify(last.room).includes('"swipes"'));
step('nobody sees who said no');

// Rematch -> results path -> tie-breaker
const rematched = new Promise((resolve) => sock.once('room:rematch', resolve));
const next = await call('POST', `/api/rooms/${code}/rematch`, { token, roomToken: host });
assert.equal(next.status, 201, next.error);
assert.equal((await rematched).code, next.room.code);
step(`rematch → new room ${next.room.code}`);

const code2 = next.room.code;
const host2 = next.roomToken;
const p1 = await call('POST', `/api/rooms/${code2}/join`, { body: { nickname: 'Ravi' } });
await call('POST', `/api/rooms/${code2}/start`, { roomToken: host2 });
const ids = next.room.options.map((o) => o.id);
for (const [i, id] of ids.entries()) {
  await call('POST', `/api/rooms/${code2}/swipes`, { roomToken: host2, body: { optionId: id, value: i < 3 ? 'like' : 'dislike' } });
}
let r;
for (const [i, id] of ids.entries()) {
  r = await call('POST', `/api/rooms/${code2}/swipes`, { roomToken: p1.roomToken, body: { optionId: id, value: i >= 3 && i < 5 ? 'like' : 'dislike' } });
}
assert.equal(r.room.status, 'results');
assert.ok(r.room.topPicks.length >= 3);
step('no unanimous match → Top Picks');

const tb = await call('POST', `/api/rooms/${code2}/tiebreak`, { roomToken: host2 });
assert.equal(tb.room.status, 'tiebreak');
await call('POST', `/api/rooms/${code2}/tiebreak/vote`, { roomToken: host2, body: { optionId: tb.room.tiebreak.optionIds[1] } });
const done = await call('POST', `/api/rooms/${code2}/tiebreak/vote`, { roomToken: p1.roomToken, body: { optionId: tb.room.tiebreak.optionIds[1] } });
assert.equal(done.room.status, 'matched');
assert.equal(done.room.winner.reason, 'tiebreak');
assert.equal(done.room.winner.optionId, tb.room.tiebreak.optionIds[1]);
step('tie-breaker vote decides winner');

const hist = await call('GET', '/api/history', { token });
assert.equal(hist.sessions.length, 2);
const opt = deck[2];
await call('POST', '/api/favorites', { token, body: { optionId: opt.id, category: 'movies', title: opt.title, url: 'javascript:alert(1)' } });
const favs = await call('GET', '/api/favorites', { token });
assert.equal(favs.favorites.length, 1);
assert.equal(favs.favorites[0].url, undefined);
step('history + favorites (unsafe links dropped)');

// Restaurants with filters
const rest = await call('POST', '/api/rooms', { token, body: { category: 'restaurants', filters: { dietary: ['vegan'], priceMax: 2, radiusKm: 40 } } });
assert.equal(rest.status, 201, rest.error);
assert.ok(rest.room.options.every((o) => o.tags.includes('vegan') && o.price <= 2));
step(`restaurant filters respected (${rest.room.options.length} vegan, ≤$$)`);

sock.close();
console.log('\nAll checks passed.');
