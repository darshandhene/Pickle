// Exercise the room's normal HTTP and Socket.IO APIs with independent memberships.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { io } from 'socket.io-client';

const api = process.env.API || 'http://localhost:4000';

async function request(path, { method = 'POST', token, roomToken, body, status = 200 } = {}) {
  const response = await fetch(api + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
      ...(roomToken && { 'x-room-token': roomToken }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${data.error || response.status}`);
  return data;
}

async function timed(samples, operation) {
  const start = performance.now();
  try {
    return await operation();
  } finally {
    samples.push(performance.now() - start);
  }
}

function p95(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return Math.ceil(sorted[Math.ceil(sorted.length * 0.95) - 1]);
}

async function waitForSnapshot(clients, revision) {
  const deadline = performance.now() + 5000;
  while (clients.some((client) => (client.state?.revision ?? -1) < revision)) {
    assert.ok(performance.now() < deadline, `all sockets must receive room revision ${revision}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function checkRoom(size, token) {
  const created = await request('/api/rooms', { token, body: { category: 'movies' }, status: 201 });
  const path = `/api/rooms/${created.room.code}`;
  const act = (roomToken, action, body, status) => request(`${path}/${action}`, { roomToken, body, status });
  const read = (roomToken) => request(path, { method: 'GET', roomToken });
  const joinMs = [];
  const swipeMs = [];
  const revoteMs = [];
  const host = created.roomToken;
  const guests = await Promise.all(Array.from({ length: size - 1 }, (_, index) =>
    timed(joinMs, () => act(undefined, 'join', { nickname: `Guest ${index + 1}` }, 201)),
  ));
  assert.equal(new Set(guests.map((guest) => guest.me.id)).size, size - 1);
  const duplicate = await act(guests[0].roomToken, 'join');
  assert.equal(duplicate.me.id, guests[0].me.id);
  assert.equal(duplicate.room.members.length, size);
  const departed = guests.pop();
  await act(departed.roomToken, 'pick', { pick: '' });
  await act(departed.roomToken, 'ready', { ready: true });
  await act(departed.roomToken, 'leave');
  const afterLeave = await read(host);
  assert.equal(afterLeave.room.progress.total, size - 1);
  assert.ok(afterLeave.room.members.every((member) => !member.ready));
  guests.push(await act(undefined, 'join', { nickname: 'Replacement guest' }, 201));

  const roomTokens = [host, ...guests.map((guest) => guest.roomToken)];
  const clients = [];
  let snapshotCount = 0;
  let observedBytes = 0;
  let maxSnapshotBytes = 0;
  async function subscribe(client) {
    client.socket.connect();
    const ack = await client.socket.timeout(10_000).emitWithAck('room:subscribe', {
      code: created.room.code, token: client.roomToken,
    });
    assert.ok(ack.ok);
    assert.equal(ack.room.members.length, size);
    if (!client.state || ack.room.revision >= client.state.revision) client.state = ack.room;
    return ack;
  }

  try {
    await Promise.all(roomTokens.map(async (roomToken, index) => {
      const socket = io(api, { transports: ['websocket'], autoConnect: false, forceNew: true });
      const client = { socket, roomToken, state: null };
      clients[index] = client;
      socket.on('room:state', (room) => {
        client.state = room;
        if (index === 0) {
          const bytes = Buffer.byteLength(JSON.stringify(room));
          snapshotCount += 1;
          observedBytes += bytes;
          maxSnapshotBytes = Math.max(maxSnapshotBytes, bytes);
        }
      });
      await subscribe(client);
    }));

    await Promise.all(roomTokens.map(async (roomToken, index) => {
      await act(roomToken, 'pick', { pick: '' });
      if (index !== size - 1) await act(roomToken, 'ready', { ready: true });
    }));
    await act(host, 'start', undefined, 409);
    await act(roomTokens.at(-1), 'ready', { ready: true });
    await act(roomTokens[1], 'start', undefined, 403);
    const start = await act(host, 'start');
    assert.equal(start.room.members.length, size);
    assert.ok(start.room.members.every((member) => member.ready));
    await act(undefined, 'join', { nickname: 'Late' }, 409);
    await waitForSnapshot(clients, start.room.revision);

    const [first, second, ...remaining] = start.room.options;
    assert.ok(first && second && remaining.length);
    const swipeRound = async (option, value) => {
      const swipes = await Promise.all(roomTokens.map((roomToken) =>
        timed(swipeMs, () => act(roomToken, 'swipes', { optionId: option.id, value, voteId: randomUUID() })),
      ));
      return swipes.reduce((latest, swipe) => swipe.room.revision > latest.room.revision ? swipe : latest);
    };
    await swipeRound(first, 'like');
    const reconnected = clients.at(-1);
    reconnected.socket.disconnect();
    await swipeRound(second, 'like');
    const recovered = await subscribe(reconnected);
    assert.deepEqual(recovered.me.swipes.map((swipe) => swipe.optionId), [first.id, second.id]);
    let result;
    for (const option of remaining) result = await swipeRound(option, 'dislike');
    assert.deepEqual(result.room.progress, { finished: size, total: size });
    assert.equal(result.room.tiebreak.awaitingChoice, true);
    assert.equal(result.room.tiebreak.swipeSummary.memberCount, size);
    assert.ok(result.room.tiebreak.swipeSummary.finalists.every((entry) => entry.likedBy === size));

    const started = await act(host, 'tiebreak/decide', { choice: 'revote', initial: true });
    await waitForSnapshot(clients, started.room.revision);
    const { endsAt } = started.room.tiebreak;
    const votes = await Promise.all(roomTokens.map((roomToken, index) =>
      timed(revoteMs, () => act(roomToken, 'tiebreak/vote', { optionId: index === 0 ? second.id : first.id, endsAt })),
    ));
    const matched = votes.find(({ room }) => room.status === 'matched');
    assert.equal(matched?.room.winner.optionId, first.id);
    assert.equal(matched.room.winner.reason, 'tiebreak');
    await waitForSnapshot(clients, matched.room.revision);
    assert.ok(clients.every((client) => client.state.winner.optionId === first.id));

    console.log(JSON.stringify({
      size, code: created.room.code, cards: start.room.options.length,
      joinP95Ms: p95(joinMs), swipeP95Ms: p95(swipeMs), revoteP95Ms: p95(revoteMs),
      snapshotsOnHost: snapshotCount, maxSnapshotBytes, snapshotBytesOnHost: observedBytes,
      socketsVerified: clients.length,
    }));
  } finally {
    for (const client of clients) client.socket.close();
  }
}

const { token } = await request('/api/auth/register', {
  status: 201,
  body: { name: 'Large-room host', email: `large-${randomUUID()}@example.test`, password: 'pickle-test-password' },
});
for (const size of [9, 25, 100]) await checkRoom(size, token);
console.log('Large-room checks passed.');
