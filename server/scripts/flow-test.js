// End-to-end check of a group session against a running API.
// Usage: API=http://localhost:4000 node scripts/flow-test.js
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
assert.match(code, /^[A-Z2-9]{6}$/);
const host = created.roomToken;
const roomAction = (roomCode, path, roomToken, body) =>
  call('POST', `/api/rooms/${roomCode}/${path}`, { roomToken, body });
const rawReady = (roomCode, roomToken, value = true) => roomAction(roomCode, 'ready', roomToken, { ready: value });
// Everyone must vote (here: Anything) before they can mark ready.
const ready = async (roomCode, roomToken, value = true) => {
  if (value === true) await roomAction(roomCode, 'pick', roomToken, { pick: '' });
  return rawReady(roomCode, roomToken, value);
};
assert.equal(created.room.members[0].ready, false);
assert.equal((await rawReady(code, host)).status, 409, 'cannot mark ready before voting');
assert.equal((await ready(code, host)).status, 200);
assert.equal((await roomAction(code, 'start', host)).status, 409);
let deck = created.room.options;
assert.ok(deck.length >= 10);
step(`room ${code} created with ${deck.length} cards (${created.room.source})`);

const g1 = await call('POST', `/api/rooms/${code}/join`, { body: { nickname: 'Ravi' } });
const g2 = await call('POST', `/api/rooms/${code}/join`, { body: { nickname: 'ravi' } });
assert.equal(g2.me.nickname, 'ravi 2');
step('two guests joined (duplicate nickname de-duplicated)');

const extra = await Promise.all(Array.from({ length: 6 }, (_, i) =>
  roomAction(code, 'join', undefined, { nickname: `Extra ${i}` }),
));
assert.ok(extra.every((guest) => guest.status === 201));
const expandedRoom = await call('GET', `/api/rooms/${code}`, { roomToken: host });
assert.equal(expandedRoom.room.members.length, 9);
for (const guest of extra) assert.equal((await roomAction(code, 'leave', guest.roomToken)).status, 200);
step('six-character room accepts a ninth player');

// Live updates over Socket.IO
const sock = io(API, { transports: ['websocket'] });
const states = [];
sock.on('room:state', (s) => states.push(s));
const sub = await sock.timeout(3000).emitWithAck('room:subscribe', { code, token: g1.roomToken });
assert.ok(sub.ok);
assert.deepEqual(sub.room.progress, { finished: 0, total: 3 });
assert.equal(sub.me.id, g1.me.id);
assert.deepEqual(sub.me.swipes, []);
assert.ok(sub.room.members.every((member) => !('finished' in member) && !('swipedCount' in member)));
step('guest subscribed to live updates');

assert.equal((await call('POST', `/api/rooms/${code}/start`, { roomToken: g1.roomToken })).status, 403);
assert.equal((await roomAction(code, 'start', host)).status, 409);
assert.equal((await ready(code, g1.roomToken, 'true')).status, 400);
assert.equal((await roomAction(code, 'filters', g1.roomToken, { filters: { genre: 'Comedy' } })).status, 403);
for (const rt of [g1.roomToken, g2.roomToken]) assert.equal((await ready(code, rt)).status, 200);
const update = sock.timeout(3000).emitWithAck('room:subscribe', { code, token: g1.roomToken });
assert.ok((await update).room.members.every((member) => member.ready));
const filtered = await roomAction(code, 'filters', host, { filters: { genre: 'Comedy', era: '2010s' } });
assert.equal(filtered.status, 200, filtered.error);
assert.equal(filtered.room.filters.era, '2010s');
assert.equal(filtered.room.filters.genre, '', 'genre is chosen by the lobby vote, not the host');
deck = filtered.room.options;
assert.ok(filtered.room.members.every((member) => !member.ready));
assert.equal((await roomAction(code, 'start', host)).status, 409);
for (const rt of [host, g1.roomToken, g2.roomToken]) assert.equal((await ready(code, rt)).status, 200);
assert.equal((await roomAction(code, 'start', host)).status, 200);
assert.equal((await roomAction(code, 'join', undefined, { nickname: 'Late' })).status, 409);
assert.equal((await roomAction(code, 'join', g1.roomToken)).status, 200);
assert.equal((await roomAction(code, 'filters', host, { filters: {} })).status, 409);
assert.equal((await ready(code, host, false)).status, 409);
step('host-only start, readiness, filter reset and late join lockout');

const [a, b, c] = deck.map((o) => o.id);
const swipe = (rt, optionId, value) => call('POST', `/api/rooms/${code}/swipes`, { roomToken: rt, body: { optionId, value } });

// Veto removes a card for everyone; second veto blocked
const veto = await swipe(g2.roomToken, a, 'veto');
assert.equal(veto.status, 200);
assert.equal((await swipe(host, a, 'like')).status, 409);
assert.equal((await swipe(g2.roomToken, b, 'veto')).status, 409);
const vetoId = veto.me.swipes.at(-1).voteId;
const vetoUndo = await roomAction(code, 'undo', g2.roomToken, { voteId: vetoId });
assert.equal(vetoUndo.undoneVoteId, vetoId);
assert.equal(vetoUndo.me.vetoUsed, false);
assert.ok(!vetoUndo.room.vetoed.includes(a));
assert.equal((await swipe(g2.roomToken, a, 'veto')).status, 200);
step('veto removes a card for everyone and Undo restores the token and card');

// Repeated Undo requests must only remove the same intended vote.
const earlier = await swipe(host, b, 'dislike');
const latest = await swipe(host, c, 'super');
assert.equal(latest.me.superUsed, true);
const duplicateBody = { voteId: latest.me.swipes.at(-1).voteId };
const undo = (rt, voteId) => roomAction(code, 'undo', rt, { voteId });
const concurrentUndos = await Promise.all([
  roomAction(code, 'undo', host, duplicateBody),
  roomAction(code, 'undo', host, duplicateBody),
]);
for (const response of concurrentUndos) {
  assert.equal(response.status, 200, response.error);
  assert.deepEqual(response.me.swipes, earlier.me.swipes, 'duplicate Undo must preserve the earlier swipe');
  assert.equal(response.me.superUsed, false);
}
assert.deepEqual(concurrentUndos.map((response) => response.undoneVoteId).sort(), [duplicateBody.voteId, null].sort());

const replacement = await swipe(host, c, 'super');
const replacementId = replacement.me.swipes.at(-1).voteId;
assert.ok(replacementId);
assert.notEqual(replacementId, duplicateBody.voteId);
const delayed = await undo(host, duplicateBody.voteId);
assert.equal(delayed.undoneVoteId, null);
assert.deepEqual(delayed.me.swipes, replacement.me.swipes);
const earlierId = earlier.me.swipes[0].voteId;
assert.ok(earlierId);
assert.equal((await undo(host, earlierId)).status, 409, 'an older vote cannot be undone');
assert.equal((await roomAction(code, 'undo', host)).status, 400, 'Undo requires a vote ID');
const superUndo = await undo(host, replacementId);
assert.equal(superUndo.undoneVoteId, replacementId);
assert.equal(superUndo.me.superUsed, false);
assert.deepEqual((await undo(host, earlierId)).me.swipes, []);
step('targeted Undo is safe to repeat and restores a spent Super Like');

const retryableSwipe = { optionId: b, value: 'like', voteId: randomUUID() };
const sendRetryable = (body = retryableSwipe) => roomAction(code, 'swipes', host, body);
const attempts = await Promise.all([sendRetryable(), sendRetryable()]);
for (const response of attempts) {
  assert.equal(response.status, 200, 'an identical swipe retry should succeed');
  assert.deepEqual(response.me.swipes, [retryableSwipe]);
}
assert.equal((await sendRetryable({ ...retryableSwipe, value: 'dislike' })).status, 409);
assert.equal((await sendRetryable({ ...retryableSwipe, optionId: c })).status, 409);
assert.equal((await sendRetryable({ ...retryableSwipe, voteId: 'invalid' })).status, 400);
assert.equal((await undo(host, retryableSwipe.voteId)).undoneVoteId, retryableSwipe.voteId);
assert.deepEqual((await sendRetryable()).me.swipes, [], 'replay must not restore an undone swipe');
assert.equal((await sendRetryable({ ...retryableSwipe, value: 'dislike' })).status, 409);
const freshSwipe = { ...retryableSwipe, voteId: randomUUID() };
assert.deepEqual((await sendRetryable(freshSwipe)).me.swipes, [freshSwipe]);
assert.deepEqual((await sendRetryable()).me.swipes, [freshSwipe]);
assert.equal((await undo(host, freshSwipe.voteId)).undoneVoteId, freshSwipe.voteId);
step('swipe requests are idempotent through Undo and a fresh swipe on the same card');


// Unanimous match on c (one Super Like)
const hostSocket = io(API, { transports: ['websocket'], autoConnect: false });
const subscribeHost = () => hostSocket.timeout(3000).emitWithAck('room:subscribe', { code, token: host });
hostSocket.connect();
const beforeSwipe = await subscribeHost();
hostSocket.disconnect();
const saved = await swipe(host, c, 'super');
assert.equal(saved.status, 200);
hostSocket.connect();
const recovered = await subscribeHost();
assert.ok(recovered.room.revision > beforeSwipe.room.revision);
assert.deepEqual(recovered.me.swipes, saved.me.swipes);
assert.equal(recovered.me.swipes[0].optionId, c);
assert.equal(recovered.me.swipes[0].value, 'super');
assert.ok(recovered.me.swipes[0].voteId);
assert.equal(recovered.me.superUsed, true);
const loaded = await call('GET', `/api/rooms/${code}`, { roomToken: host });
assert.deepEqual(loaded.me, recovered.me);
hostSocket.disconnect();
step('disconnect preserves membership and reconnect restores private state');
assert.equal((await swipe(host, b, 'super')).status, 409);
const concurrent = await Promise.all([swipe(g1.roomToken, c, 'like'), swipe(g2.roomToken, c, 'like')]);
assert.ok(concurrent.every((response) => response.status === 200));
// Everyone liking a card no longer ends the round: everyone sees every card.
assert.ok(concurrent.every((response) => response.room.status === 'swiping'));
let last;
let finalSwipe;
for (const rt of [host, g1.roomToken, g2.roomToken]) {
  for (const optionId of [b, ...deck.slice(3).map((o) => o.id)]) {
    finalSwipe = { optionId, value: 'dislike', voteId: randomUUID() };
    last = await roomAction(code, 'swipes', rt, finalSwipe);
  }
}
assert.equal(last.room.status, 'matched');
assert.equal(last.room.winner.optionId, c);
assert.equal(last.room.winner.reason, 'majority');
const finalReplay = await roomAction(code, 'swipes', g2.roomToken, finalSwipe);
assert.equal(finalReplay.status, 200, 'the final swipe can be retried after deciding the winner');
assert.equal(finalReplay.room.revision, last.room.revision);
assert.deepEqual(finalReplay.room.winner, last.room.winner);
await new Promise((r) => setTimeout(r, 300));
assert.equal(states.at(-1).status, 'matched');
step('everyone swipes the full deck; the majority pick is broadcast in real time');

// Privacy: public state never includes individual swipes
assert.ok(!JSON.stringify(last.room).includes('"swipes"'));
assert.ok(!JSON.stringify(last.room).includes('voteId'));
assert.equal((await undo(host, saved.me.swipes[0].voteId)).status, 409, 'finished rounds cannot be undone');
step('vote IDs are private and finished rounds cannot be undone');

// Rematch -> results path -> tie-breaker
const rematched = new Promise((resolve) => sock.once('room:rematch', resolve));
const next = await call('POST', `/api/rooms/${code}/rematch`, { token, roomToken: host });
assert.equal(next.status, 201, next.error);
assert.equal((await rematched).code, next.room.code);
step(`rematch → new room ${next.room.code}`);

const code2 = next.room.code;
const host2 = next.roomToken;
assert.equal(next.room.members.length, 3);
assert.equal(next.me.superUsed, false);
const p1 = await roomAction(code2, 'join', g1.roomToken);
const p2 = await roomAction(code2, 'join', g2.roomToken);
assert.equal(p1.me.id, g1.me.id);
assert.equal(p2.me.id, g2.me.id);
assert.equal(p2.me.vetoUsed, false);
assert.ok(next.room.members.every((member) => !member.ready));
for (const rt of [host2, p1.roomToken, p2.roomToken]) assert.equal((await ready(code2, rt)).status, 200);
assert.equal((await roomAction(code2, 'start', host2)).status, 200);
const ids = next.room.options.map((o) => o.id);
for (const [i, id] of ids.entries()) {
  await call('POST', `/api/rooms/${code2}/swipes`, { roomToken: host2, body: { optionId: id, value: i < 3 ? 'like' : 'dislike' } });
}
let r;
for (const [i, id] of ids.entries()) {
  r = await call('POST', `/api/rooms/${code2}/swipes`, { roomToken: p1.roomToken, body: { optionId: id, value: i < 2 ? 'like' : 'dislike' } });
}
assert.deepEqual(r.room.progress, { finished: 2, total: 3 });
for (const optionId of ids) {
  r = await roomAction(code2, 'swipes', p2.roomToken, { optionId, value: 'dislike' });
}
// p2 liked nothing while the others did: one second look at their likes before the result.
assert.equal(r.room.status, 'swiping');
assert.deepEqual(r.room.secondLook.memberIds, [p2.me.id]);
assert.ok(r.room.secondLook.optionIds.includes(ids[0]) && r.room.secondLook.optionIds.includes(ids[1]));
assert.equal((await roomAction(code2, 'second-look', p1.roomToken, { optionIds: [] })).status, 409, 'only the person who passed answers');
r = await roomAction(code2, 'second-look', p2.roomToken, { optionIds: [] }); // "Fine, they choose"
step('passed on everything → second look, then the others decide');
// ids[0] and ids[1] both got 2 yes votes. The host decides how to break the tie.
assert.equal(r.room.status, 'tiebreak');
assert.deepEqual(r.room.tiebreak.optionIds, [ids[0], ids[1]]);
assert.equal(r.room.tiebreak.awaitingChoice, true, 'the host sees the tie summary before a timer starts');
assert.equal(r.room.tiebreak.endsAt, null);
assert.equal((await roomAction(code2, 'tiebreak/vote', p1.roomToken, {
  optionId: ids[0], endsAt: null,
})).status, 409);
assert.equal((await roomAction(code2, 'tiebreak/decide', p1.roomToken, {
  choice: 'pickle', initial: true,
})).status, 403);
step('tied top picks wait for the host to choose');
assert.deepEqual(r.room.progress, { finished: 3, total: 3 });
assert.ok(r.room.members.every((member) => !('finished' in member) && !('swipedCount' in member)));

const tb = await roomAction(code2, 'tiebreak/decide', host2, { choice: 'revote', initial: true });
assert.equal(tb.status, 200, tb.error);
assert.ok(new Date(tb.room.tiebreak.endsAt) > new Date());
assert.equal((await call('POST', `/api/rooms/${code2}/tiebreak`, { roomToken: host2 })).status, 409);
const opposing = await roomAction(code2, 'tiebreak/vote', p2.roomToken, { optionId: tb.room.tiebreak.optionIds[0] });
assert.equal(opposing.me.tiebreakVote, tb.room.tiebreak.optionIds[0]);
assert.ok(!('votes' in opposing.room.tiebreak));
assert.equal((await roomAction(code2, 'tiebreak/vote', p2.roomToken, { optionId: tb.room.tiebreak.optionIds[1] })).status, 409);
assert.equal((await roomAction(code2, 'rematch', host2)).status, 409);
assert.equal((await roomAction(code2, 'tiebreak/vote', host2, { optionId: tb.room.tiebreak.optionIds[1] })).status, 200);
assert.equal((await roomAction(code2, 'leave', p2.roomToken)).status, 200);
const afterVoterLeft = await call('GET', `/api/rooms/${code2}`, { roomToken: p1.roomToken });
assert.equal(afterVoterLeft.room.status, 'tiebreak');
assert.equal(afterVoterLeft.room.tiebreak.voteCount, 1);
assert.equal(afterVoterLeft.me.tiebreakVote, null);
const done = await roomAction(code2, 'tiebreak/vote', p1.roomToken, { optionId: tb.room.tiebreak.optionIds[1] });
assert.equal(done.room.status, 'matched');
assert.equal(done.room.winner.reason, 'tiebreak');
assert.equal(done.room.winner.optionId, tb.room.tiebreak.optionIds[1]);
step('revote rejects duplicate votes, ignores people who left, and the majority wins');

const hist = await call('GET', '/api/history', { token });
assert.equal(hist.sessions.length, 2);
const opt = deck[2];
await call('POST', '/api/favorites', { token, body: { optionId: opt.id, category: 'movies', title: opt.title, url: 'javascript:alert(1)' } });
const favs = await call('GET', '/api/favorites', { token });
assert.equal(favs.favorites.length, 1);
assert.equal(favs.favorites[0].url, undefined);
step('history + favorites (unsafe links dropped)');

// Exhaust a deck, then replay it and enter an editable preferences lobby.
const recovery = await roomAction(code2, 'rematch', host2, { mode: 'review' });
assert.equal(recovery.status, 201, recovery.error);
assert.deepEqual(recovery.room.options, done.room.options);
const recoveryCode = recovery.room.code;
assert.equal((await roomAction(recoveryCode, 'ready', p1.roomToken, { ready: true })).status, 403);
const recoveryGuest = await roomAction(recoveryCode, 'join', p1.roomToken);
const recoveryHost = recovery.roomToken;
for (const rt of [recoveryHost, recoveryGuest.roomToken]) {
  assert.equal((await ready(recoveryCode, rt)).status, 200);
}
assert.equal((await roomAction(recoveryCode, 'start', recoveryHost)).status, 200);
let exhausted;
for (const { id: optionId } of recovery.room.options) {
  assert.equal((await roomAction(recoveryCode, 'swipes', recoveryHost, { optionId, value: 'dislike' })).status, 200);
  exhausted = await roomAction(recoveryCode, 'swipes', recoveryGuest.roomToken, { optionId, value: 'dislike' });
  assert.equal(exhausted.status, 200);
}
assert.equal(exhausted.room.status, 'results');
assert.equal(exhausted.room.winner, null);
assert.deepEqual(exhausted.room.topPicks, []);
assert.equal((await roomAction(recoveryCode, 'tiebreak', recoveryHost)).status, 409);
assert.equal((await roomAction(recoveryCode, 'finalize', recoveryHost)).status, 400);
const prefsRound = await roomAction(recoveryCode, 'rematch', recoveryHost, { mode: 'preferences' });
assert.equal(prefsRound.status, 201, prefsRound.error);
assert.equal(prefsRound.room.needsFilterEdit, true);
assert.deepEqual(prefsRound.me.swipes, []);
const prefCode = prefsRound.room.code;
const prefGuest = await roomAction(prefCode, 'join', recoveryGuest.roomToken);
for (const rt of [prefsRound.roomToken, prefGuest.roomToken]) assert.equal((await ready(prefCode, rt)).status, 200);
assert.equal((await roomAction(prefCode, 'start', prefsRound.roomToken)).status, 409);
const updatedDeck = await roomAction(prefCode, 'filters', prefsRound.roomToken, { filters: { genre: 'Comedy' } });
assert.equal(updatedDeck.status, 200);
assert.equal(updatedDeck.room.needsFilterEdit, false);
assert.ok(updatedDeck.room.members.every((member) => !member.ready));
for (const rt of [prefsRound.roomToken, prefGuest.roomToken]) assert.equal((await ready(prefCode, rt)).status, 200);
assert.equal((await roomAction(prefCode, 'start', prefsRound.roomToken)).status, 200);
const onlyPick = updatedDeck.room.options[0].id;
assert.equal((await roomAction(prefCode, 'swipes', prefsRound.roomToken, { optionId: onlyPick, value: 'like' })).status, 200);
const endedEarly = await roomAction(prefCode, 'end', prefsRound.roomToken);
assert.equal(endedEarly.room.status, 'matched');
assert.equal(endedEarly.room.winner.optionId, onlyPick);
assert.equal((await roomAction(prefCode, 'tiebreak', prefsRound.roomToken)).status, 409);
step('review preserves the deck, all-pass produces no picks, and preference recovery requires a saved edit');

// Both preview URLs use the same discovery service as room creation.
const previewInput = { category: 'restaurants', filters: { radiusKm: 4, dietary: ['vegetarian'] } };
assert.equal((await call('POST', '/api/discovery/preview', { body: previewInput })).status, 401);
const discovery = await call('POST', '/api/discovery/preview', { token, body: previewInput });
const legacyPreview = await call('POST', '/api/rooms/preview', { token, body: previewInput });
assert.equal(discovery.status, 200, discovery.error);
assert.equal(discovery.count, legacyPreview.count);
assert.equal(discovery.source, legacyPreview.source);
assert.equal((await call('POST', '/api/discovery/preview', { token, body: { category: 'movies', filters: [] } })).status, 400);
step('shared discovery preview and legacy compatibility');

// Restaurants with filters
const rest = await call('POST', '/api/rooms', { token, body: { category: 'restaurants', filters: { dietary: ['vegan'], priceMax: 2, radiusKm: 35 } } });
assert.equal(rest.status, 201, rest.error);
assert.ok(rest.room.options.every((o) => o.tags.includes('vegan')));
if (rest.room.source !== 'openstreetmap') {
  assert.ok(rest.room.options.every((o) => o.price <= 2));
}
step(`restaurant filters respected (${rest.room.options.length} vegan, ≤$$)`);

assert.equal((await ready(rest.room.code, rest.roomToken)).status, 200);
const empty = await roomAction(rest.room.code, 'filters', rest.roomToken, {
  filters: { area: 'savoy', radiusKm: 1, cuisine: 'Steakhouse', dietary: ['vegan', 'halal'] },
});
assert.equal(empty.status, 422, empty.error);
const unchanged = await call('GET', `/api/rooms/${rest.room.code}`, { roomToken: rest.roomToken });
assert.deepEqual(unchanged.room.filters, rest.room.filters);
assert.deepEqual(unchanged.room.options, rest.room.options);
assert.equal(unchanged.room.members[0].ready, true);
step('empty filter edit preserves deck and readiness');

const leaveRoom = await call('POST', '/api/rooms', { token, body: { category: 'movies' } });
const leaveCode = leaveRoom.room.code;
const leaving = await roomAction(leaveCode, 'join', undefined, { nickname: 'Leaving' });
const staying = await roomAction(leaveCode, 'join', undefined, { nickname: 'Staying' });
for (const rt of [leaveRoom.roomToken, leaving.roomToken, staying.roomToken]) {
  assert.equal((await ready(leaveCode, rt)).status, 200);
}
assert.equal((await roomAction(leaveCode, 'start', leaveRoom.roomToken)).status, 200);
const leaveOption = leaveRoom.room.options[0].id;
assert.equal((await roomAction(leaveCode, 'swipes', leaving.roomToken, { optionId: leaveOption, value: 'veto' })).status, 200);
const departureSocket = io(API, { transports: ['websocket'] });
const attach = () => departureSocket.timeout(3000).emitWithAck('room:subscribe', { code: leaveCode, token: leaving.roomToken });
assert.ok((await attach()).ok);
const departed = new Promise((resolve) => departureSocket.once('room:left', resolve));
const updatesAfterLeave = [];
departureSocket.on('room:state', (state) => updatesAfterLeave.push(state));
assert.equal((await roomAction(leaveCode, 'leave', leaving.roomToken)).status, 200);
assert.equal((await departed).code, leaveCode);
assert.equal((await attach()).rejoin, true);
const afterLeave = await call('GET', `/api/rooms/${leaveCode}`, { roomToken: leaving.roomToken });
assert.equal(afterLeave.me, null);
assert.deepEqual(afterLeave.room.progress, { finished: 0, total: 2 });
assert.ok(!afterLeave.room.vetoed.includes(leaveOption));
assert.equal((await roomAction(leaveCode, 'swipes', staying.roomToken, { optionId: leaveOption, value: 'like' })).status, 200);
assert.deepEqual(updatesAfterLeave, []);
assert.equal((await roomAction(leaveCode, 'leave', staying.roomToken)).status, 200);
assert.equal((await call('GET', `/api/rooms/${leaveCode}`)).room.status, 'closed');
departureSocket.close();
step('explicit leave removes veto and completion contribution and revokes the socket');
async function checkTwoPersonTie(category, votePattern, noSharedPick, expectedSupport, score = 2, choice = 'revote') {
  const created = await call('POST', '/api/rooms', { token, body: { category } });
  assert.equal(created.status, 201, created.error);
  const roomCode = created.room.code;
  const guest = await roomAction(roomCode, 'join', undefined, { nickname: 'Tie guest' });
  assert.equal(guest.status, 201, guest.error);
  const participants = [created.roomToken, guest.roomToken];
  for (const rt of participants) assert.equal((await ready(roomCode, rt)).status, 200);
  const started = await roomAction(roomCode, 'start', created.roomToken);
  assert.equal(started.status, 200, started.error);
  const options = started.room.options;
  assert.ok(options.length >= expectedSupport.length);

  let result;
  for (const [index, rt] of participants.entries()) {
    for (const [position, { id: optionId }] of options.entries()) {
      const value = votePattern(index, position);
      result = await roomAction(roomCode, 'swipes', rt, { optionId, value });
      assert.equal(result.status, 200, result.error);
    }
  }

  assert.equal(result.room.status, 'tiebreak');
  assert.equal(result.room.tiebreak.round, 1);
  assert.equal(result.room.tiebreak.awaitingChoice, true);
  assert.equal(result.room.tiebreak.endsAt, null);
  const expectedFinalists = expectedSupport.map((likedBy, i) => ({ optionId: options[i].id, likedBy }));
  const sorted = (finalists) => [...finalists].sort((a, b) => a.optionId.localeCompare(b.optionId));
  for (const rt of participants) {
    const reloaded = await call('GET', `/api/rooms/${roomCode}`, { roomToken: rt });
    assert.equal(reloaded.status, 200, reloaded.error);
    const { swipeSummary } = reloaded.room.tiebreak;
    assert.equal(swipeSummary?.noSharedPick, noSharedPick, 'first revote includes a swipe summary');
    assert.equal(swipeSummary.memberCount, 2);
    assert.equal(swipeSummary.score, score);
    assert.equal(swipeSummary.otherOptions.length, options.length - expectedFinalists.length);
    assert.ok(swipeSummary.otherOptions.every((option) => option.score < score));
    assert.deepEqual(sorted(swipeSummary.finalists), sorted(expectedFinalists));
  }

  const action = (selected) => roomAction(roomCode, 'tiebreak/decide', participants[0], { choice: selected, initial: true });
  if (choice === 'pickle') {
    const race = await Promise.all([action('pickle'), action('pickle')]);
    assert.deepEqual(race.map((entry) => entry.status).sort(), [200, 409]);
    const resolved = race.find((entry) => entry.status === 200);
    assert.equal(resolved.room.status, 'matched');
    assert.equal(resolved.room.winner.reason, 'pickle');
    assert.ok(['open', 'closer', 'rating', 'coin'].includes(resolved.room.winner.why));
    assert.ok(expectedFinalists.some((entry) => entry.optionId === resolved.room.winner.optionId));
    const guestResult = await call('GET', `/api/rooms/${roomCode}`, { roomToken: participants[1] });
    assert.deepEqual(guestResult.room.winner, resolved.room.winner);
    return;
  }
  const startedRevote = await action('revote');
  assert.equal(startedRevote.status, 200, startedRevote.error);
  const { optionIds, endsAt } = startedRevote.room.tiebreak;
  assert.equal(startedRevote.room.tiebreak.awaitingChoice, false);
  assert.ok(new Date(endsAt) > new Date());
  assert.equal((await action('pickle')).status, 409);
  const guestRound = await call('GET', `/api/rooms/${roomCode}`, { roomToken: participants[1] });
  assert.equal(guestRound.room.tiebreak.endsAt, endsAt);
  const first = await roomAction(roomCode, 'tiebreak/vote', participants[0], { optionId: optionIds[0], endsAt });
  assert.equal(first.status, 200, first.error);
  const second = await roomAction(roomCode, 'tiebreak/vote', participants[1], { optionId: optionIds.at(-1), endsAt });
  assert.equal(second.status, 200, second.error);
  assert.equal(second.room.tiebreak.round, 2);
  assert.equal(second.room.tiebreak.swipeSummary, null);
}

await checkTwoPersonTie('restaurants', (member, card) => member === card ? 'like' : 'dislike', true, [1, 1], 1);
step('two diners with different favorites see split support on the first revote');

await checkTwoPersonTie('restaurants', (member, card) => {
  if (card === 0) return 'like';
  return card === 1 && member === 0 ? 'super' : 'dislike';
}, false, [2, 1]);
step('a mutually liked restaurant keeps the standard score-tie explanation');

await checkTwoPersonTie('movies', (_member, card) => card < 6 ? 'like' : 'dislike', false, [2, 2, 2, 2, 2, 2]);
step('two viewers who like the same six movies see every shared finalist');

await checkTwoPersonTie('movies', (member, card) => {
  if (card < 2) return 'like';
  return card === 2 && member === 0 ? 'super' : 'dislike';
}, false, [2, 2, 1]);
step('two viewers see accurate support for shared Likes and a single Super Like');

await checkTwoPersonTie('movies', (member, card) => {
  if (card < 7) return 'like';
  return card === 7 && member === 0 ? 'like' : 'dislike';
}, false, Array(7).fill(2), 2, 'pickle');
step('Pickle chooses from all seven tied leaders and cannot choose the lower-scoring card');

await checkTwoPersonTie('movies', () => 'like', false, Array(20).fill(2));
step('all twenty tied movies can receive a revote');

async function finishRoundWithVeto(hostKeepsSuper, guestLikesOption) {
  const created = await call('POST', '/api/rooms', { token, body: { category: 'movies' } });
  assert.equal(created.status, 201, created.error);
  const roomCode = created.room.code;
  const guest = await roomAction(roomCode, 'join', undefined, { nickname: 'Second Look guest' });
  assert.equal(guest.status, 201, guest.error);
  const hostAction = (path, body) => roomAction(roomCode, path, created.roomToken, body);
  const guestAction = (path, body) => roomAction(roomCode, path, guest.roomToken, body);
  for (const rt of [created.roomToken, guest.roomToken]) {
    assert.equal((await ready(roomCode, rt)).status, 200);
  }
  const started = await hostAction('start');
  assert.equal(started.status, 200, started.error);
  const [vetoed, favorite, ...rest] = started.room.options.map((option) => option.id);
  assert.ok(vetoed && favorite && rest.length);
  for (const optionId of [vetoed, favorite, ...rest]) {
    const value = optionId === vetoed ? 'like' : optionId === favorite && hostKeepsSuper ? 'super' : 'dislike';
    assert.equal((await hostAction('swipes', { optionId, value })).status, 200);
  }
  for (const optionId of [favorite, ...rest]) {
    const value = optionId === favorite && guestLikesOption ? 'like' : 'dislike';
    assert.equal((await guestAction('swipes', { optionId, value })).status, 200);
  }
  const result = await guestAction('swipes', { optionId: vetoed, value: 'veto' });
  assert.equal(result.status, 200, result.error);
  return { result, hostId: created.me.id, favorite, vetoed, hostAction, guestAction };
}

const vetoedLike = await finishRoundWithVeto(false, true);
assert.equal(vetoedLike.result.room.status, 'swiping', 'the person whose only Like was vetoed gets a Second Look');
assert.deepEqual(vetoedLike.result.room.secondLook.memberIds, [vetoedLike.hostId]);
assert.deepEqual(vetoedLike.result.room.secondLook.optionIds, [vetoedLike.favorite]);
const allowedPick = await vetoedLike.hostAction('second-look', { optionIds: [vetoedLike.vetoed, vetoedLike.favorite] });
assert.equal(allowedPick.status, 200, allowedPick.error);
assert.equal(allowedPick.room.winner.optionId, vetoedLike.favorite);
assert.equal(allowedPick.room.winner.yes, 2);
step('vetoing a member’s only Like offers a Second Look at eligible favorites');

const restored = await finishRoundWithVeto(false, true);
const secondLookVetoId = restored.result.me.swipes.at(-1).voteId;
const restoredVote = await restored.guestAction('undo', { voteId: secondLookVetoId });
assert.equal(restoredVote.undoneVoteId, secondLookVetoId);
assert.equal(restoredVote.room.secondLook, null);
const restoredResult = await restored.guestAction('swipes', { optionId: restored.vetoed, value: 'dislike' });
assert.equal(restoredResult.room.status, 'tiebreak');
assert.equal(restoredResult.room.secondLook, null);
assert.ok(restoredResult.room.tiebreak.optionIds.includes(restored.vetoed));
step('undoing a Veto makes the original Like eligible again');

const eligibleSuper = await finishRoundWithVeto(true, true);
assert.equal(eligibleSuper.result.room.status, 'matched');
assert.equal(eligibleSuper.result.room.winner.optionId, eligibleSuper.favorite);
assert.equal(eligibleSuper.result.room.secondLook, null);
step('an eligible Super Like skips Second Look');

const allLikesVetoed = await finishRoundWithVeto(false, false);
assert.equal(allLikesVetoed.result.room.status, 'results');
assert.equal(allLikesVetoed.result.room.secondLook, null);
assert.deepEqual(allLikesVetoed.result.room.topPicks, []);
step('every Like vetoed produces no Second Look candidates');

sock.close();
console.log('\nAll checks passed.');
