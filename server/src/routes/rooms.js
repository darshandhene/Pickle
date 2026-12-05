import { Router } from 'express';
import { Room } from '../models/Room.js';
import { httpError, optionalUser, requireUser, signRoomToken, verifyRoomToken } from '../middleware/auth.js';
import { buildDeck, enrichWinner, sanitizeFilters } from '../services/deck.js';
import { cleanAvatar, randomAvatar } from '../services/avatars.js';
import {
  MAX_MEMBERS, SWIPE_VALUES, TIEBREAK_SECONDS, activeMembers, advance, expireTiebreak, isEnded,
  memberState, privateState, publicRoom, randomCode, resolveTiebreak, setWinner, startTiebreak,
  topPicks, vetoedIds, withRoomLock,
} from '../services/roomLogic.js';

const router = Router();

const normCode = (code) => String(code || '').trim().toUpperCase().slice(0, 8);

async function loadRoom(code) {
  const room = await Room.findOne({ code: normCode(code) });
  if (!room) throw httpError(404, 'We couldn’t find that room. Check the code and try again.');
  return room;
}

/** Which member is calling? Proven by the x-room-token header. */
function memberFromRequest(req, room, { required = true } = {}) {
  const token = req.get('x-room-token');
  let member = null;
  if (token) {
    try {
      const p = verifyRoomToken(token);
      if (p.r === room.code) member = room.members.id(p.m);
    } catch {
      // fall through
    }
  }
  if (member?.left) member = null;
  if (!member && required) throw httpError(403, 'You’re not in this room. Join it first.');
  return member;
}

function requireHost(room, member) {
  if (member.id !== room.hostMemberId) throw httpError(403, 'Only the host can do that.');
}

function broadcast(req, room) {
  req.app.get('io')?.to(room.code).emit('room:state', publicRoom(room));
}

async function uniqueCode() {
  for (let i = 0; i < 10; i += 1) {
    const code = randomCode();
    if (!(await Room.exists({ code }))) return code;
  }
  throw new Error('Could not allocate a room code');
}

/** Save, enrich a fresh winner, broadcast, respond with the caller's view. */
async function commit(req, res, room, member, status = 200) {
  if (room.status === 'matched' && room.isModified('winner')) await enrichWinner(room);
  await room.save();
  broadcast(req, room);
  res.status(status).json({ room: publicRoom(room), me: member ? privateState(room, member.id) : null });
}

/** A signed-in person's avatar as plain numbers, copied into the room. */
const plainAvatar = (user) => user.toPublic().avatar || undefined;

async function createRoom(user, category, filters) {
  if (!['restaurants', 'movies'].includes(category)) throw httpError(400, 'Choose Restaurants or Movies.');
  const clean = sanitizeFilters(category, filters);
  const { options, source, notice, theatres, theatresNear } = await buildDeck(category, clean);
  if (!options.length) {
    throw httpError(422, 'Nothing matches those filters. Try a bigger radius, a higher price range or fewer restrictions.');
  }
  const room = new Room({ code: await uniqueCode(), category, filters: clean, options, source, notice, theatres, theatresNear });
  room.members.push({ userId: user._id, nickname: user.name.slice(0, 24), avatar: plainAvatar(user) });
  const host = room.members[0];
  room.hostMemberId = host.id;
  await room.save();
  return { room, host };
}

// POST /api/rooms: create a room and its deck. Hosts need an account.
router.post('/', requireUser, async (req, res) => {
  const { room, host } = await createRoom(req.user, req.body?.category, req.body?.filters || {});
  res.status(201).json({ room: publicRoom(room), me: privateState(room, host.id), roomToken: signRoomToken(room.code, host.id) });
});

// POST /api/rooms/preview: how many options the current filters would give, before creating a room.
// Powers the wizard's live "14 options fit" count. Nothing is saved.
router.post('/preview', requireUser, async (req, res) => {
  const category = req.body?.category;
  if (!['restaurants', 'movies'].includes(category)) throw httpError(400, 'Choose Restaurants or Movies.');
  const { options, source, notice, theatres, theatresNear } = await buildDeck(category, sanitizeFilters(category, req.body?.filters || {}));
  res.json({
    count: options.length,
    source,
    notice: notice || '',
    theatresNear: theatresNear || null,
    theatres: (theatres || []).slice(0, 4),
    sample: options.slice(0, 3).map((o) => ({ id: o.id, title: o.title, emoji: o.emoji, image: o.image })),
  });
});

// GET /api/rooms/:code: room details (plus your own state if you are a member).
router.get('/:code', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    if (expireTiebreak(room)) {
      await room.save();
      broadcast(req, room);
    }
    const member = memberFromRequest(req, room, { required: false });
    res.json({ room: publicRoom(room), me: member ? privateState(room, member.id) : null });
  });
});

// POST /api/rooms/:code/join: join as a signed-in member or as a guest with a nickname.
router.post('/:code/join', optionalUser, async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);

    // Already in (same browser token, or same account on another device)?
    const existing =
      memberFromRequest(req, room, { required: false }) ||
      (req.user && room.members.find((m) => m.userId?.equals(req.user._id) && !m.left));
    if (existing) {
      return res.json({ room: publicRoom(room), me: privateState(room, existing.id), roomToken: signRoomToken(room.code, existing.id) });
    }

    if (isEnded(room)) throw httpError(409, 'This round has already ended.');
    if (activeMembers(room).length >= MAX_MEMBERS) throw httpError(409, `This room is full (${MAX_MEMBERS} people max).`);

    let nickname = String(req.body?.nickname || req.user?.name || '').trim().replace(/\s+/g, ' ').slice(0, 20);
    if (!nickname) throw httpError(400, 'Pick a nickname so your friends know who you are.');
    const taken = new Set(activeMembers(room).map((m) => m.nickname.toLowerCase()));
    if (taken.has(nickname.toLowerCase())) {
      let n = 2;
      while (taken.has(`${nickname} ${n}`.toLowerCase())) n += 1;
      nickname = `${nickname} ${n}`;
    }

    room.members.push({ userId: req.user?._id, nickname, avatar: req.user ? plainAvatar(req.user) : cleanAvatar(req.body?.avatar) || randomAvatar() });
    const member = room.members[room.members.length - 1];
    await room.save();
    broadcast(req, room);
    res.status(201).json({ room: publicRoom(room), me: privateState(room, member.id), roomToken: signRoomToken(room.code, member.id) });
  });
});

// POST /api/rooms/:code/start: host starts swiping.
router.post('/:code/start', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'lobby') throw httpError(409, 'This round has already started.');
    room.status = 'swiping';
    room.startedAt = new Date();
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/swipes: like, dislike, super (counts double) or veto (removes for everyone).
router.post('/:code/swipes', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    const { optionId, value } = req.body || {};
    if (room.status !== 'swiping') throw httpError(409, room.status === 'lobby' ? 'Wait for the host to start.' : 'Swiping is over for this round.');
    if (!SWIPE_VALUES.includes(value)) throw httpError(400, 'Unknown swipe.');
    if (!room.options.some((o) => o.id === optionId)) throw httpError(404, 'That card isn’t in this deck.');
    if (vetoedIds(room).has(optionId)) throw httpError(409, 'Someone already vetoed that one.');
    if (room.swipes.some((s) => s.memberId === member.id && s.optionId === optionId)) throw httpError(409, 'You already swiped on that one.');
    const st = memberState(room, member.id);
    if (value === 'super' && st.superUsed) throw httpError(409, 'You’ve already used your Super Like.');
    if (value === 'veto' && st.vetoUsed) throw httpError(409, 'You’ve already used your Veto.');

    room.swipes.push({ memberId: member.id, optionId, value });
    advance(room);
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/undo: take back your last swipe.
router.post('/:code/undo', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (room.status !== 'swiping') throw httpError(409, 'You can only undo while swiping.');
    let idx = -1;
    for (let i = room.swipes.length - 1; i >= 0; i -= 1) {
      if (room.swipes[i].memberId === member.id) { idx = i; break; }
    }
    if (idx === -1) throw httpError(409, 'Nothing to undo yet.');
    room.swipes.splice(idx, 1);
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/leave
router.post('/:code/leave', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    member.left = true;
    const remaining = activeMembers(room);
    if (member.id === room.hostMemberId && remaining.length) {
      // Prefer someone with an account so rematch still works.
      room.hostMemberId = (remaining.find((m) => m.userId) || remaining[0]).id;
    }
    if (!remaining.length && room.status === 'lobby') room.status = 'closed';
    advance(room);
    await room.save();
    broadcast(req, room);
    res.json({ ok: true });
  });
});

// POST /api/rooms/:code/end: host stops swiping early and goes to results.
router.post('/:code/end', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'swiping') throw httpError(409, 'Swiping isn’t in progress.');
    room.status = 'results';
    room.endedAt = new Date();
    await commit(req, res, room, member);
  });
});

// GET /api/rooms/:code/results: the match, or the ranked Top Picks.
router.get('/:code/results', async (req, res) => {
  const room = await loadRoom(req.params.code);
  if (!isEnded(room)) throw httpError(409, 'Results are ready once everyone has finished swiping.');
  const pub = publicRoom(room);
  const byId = (id) => room.options.find((o) => o.id === id);
  res.json({
    status: room.status,
    winner: pub.winner ? { ...pub.winner, option: byId(pub.winner.optionId) } : null,
    topPicks: topPicks(room).map((p) => ({ ...p, option: byId(p.optionId) })),
  });
});

// POST /api/rooms/:code/finalize: host accepts a Top Pick (default: #1).
router.post('/:code/finalize', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'results') throw httpError(409, 'There’s nothing to finalize.');
    const picks = topPicks(room);
    const optionId = req.body?.optionId || picks[0]?.optionId;
    if (!picks.some((p) => p.optionId === optionId)) throw httpError(400, 'Pick one of the Top Picks.');
    setWinner(room, optionId, 'top-pick');
    await commit(req, res, room, member);
  });
});

// Tie-breaker timers live in memory; GET /:code also resolves expired ones after a restart.
const timers = new Map();

// POST /api/rooms/:code/tiebreak: host starts a 30-second vote between the top 3.
router.post('/:code/tiebreak', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'results') throw httpError(409, 'A tie-breaker can only start from the results screen.');
    if (startTiebreak(room)) {
      clearTimeout(timers.get(code));
      const io = req.app.get('io');
      timers.set(code, setTimeout(() => {
        timers.delete(code);
        withRoomLock(code, async () => {
          const r = await Room.findOne({ code });
          if (r && expireTiebreak(r)) {
            await enrichWinner(r);
            await r.save();
            io?.to(code).emit('room:state', publicRoom(r));
          }
        }).catch((err) => console.error('[tiebreak]', err));
      }, TIEBREAK_SECONDS * 1000 + 250));
    }
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/tiebreak/vote
router.post('/:code/tiebreak/vote', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (expireTiebreak(room)) return commit(req, res, room, member);
    if (room.status !== 'tiebreak') throw httpError(409, 'The tie-breaker is over.');
    const { optionId } = req.body || {};
    if (!room.tiebreak.optionIds.includes(optionId)) throw httpError(400, 'Vote for one of the finalists.');
    if (room.tiebreak.votes.some((v) => v.memberId === member.id)) throw httpError(409, 'You already voted.');
    room.tiebreak.votes.push({ memberId: member.id, optionId });
    if (room.tiebreak.votes.length >= activeMembers(room).length) {
      resolveTiebreak(room);
      clearTimeout(timers.get(code));
      timers.delete(code);
    }
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/rematch: same group, same filters, fresh deck.
router.post('/:code/rematch', requireUser, async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (!isEnded(room)) throw httpError(409, 'Finish this round first.');
    if (room.nextRoomCode) throw httpError(409, 'A new round has already been started.');
    const { room: next, host } = await createRoom(req.user, room.category, room.filters);
    room.nextRoomCode = next.code;
    await room.save();
    broadcast(req, room);
    req.app.get('io')?.to(room.code).emit('room:rematch', { code: next.code });
    res.status(201).json({ room: publicRoom(next), me: privateState(next, host.id), roomToken: signRoomToken(next.code, host.id) });
  });
});

export default router;
