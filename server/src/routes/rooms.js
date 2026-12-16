import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { Room } from '../models/Room.js';
import { revokeRoomMembership } from '../socket.js';
import { previewDiscovery } from './discovery.js';
import { httpError, optionalUser, requireUser, signRoomToken, verifyRoomToken } from '../middleware/auth.js';
import { buildDeck, enrichWinner, sanitizeFilters } from '../services/deck.js';
import { CUISINES, GENRES } from '../services/sampleData.js';
import { cleanAvatar, randomAvatar } from '../services/avatars.js';
import {
  MAX_MEMBERS, SWIPE_VALUES, activeMembers, activeTiebreakVotes, advance, decide, expireTiebreak, isEnded,
  answerSecondLook, expireSecondLook, memberState, pickleDecides, pickWinners, privateState, publicRoom, randomCode, resolveTiebreak, revoteAgain, setWinner, startTiebreak,
  swipeVoteId, topPicks, vetoedIds, withRoomLock,
} from '../services/roomLogic.js';

const router = Router();

const normCode = (code) => String(code || '').trim().toUpperCase().slice(0, 8);

async function loadRoom(code) {
  const room = await Room.findOne({ code: normCode(code) });
  if (!room) throw httpError(404, 'We couldn’t find that room. Check the code and try again.');
  return room;
}

/** Which member is calling? Proven by the x-room-token header. */
function memberFromRequest(req, room, { required = true, allowPreviousRound = false } = {}) {
  const token = req.get('x-room-token');
  let member = null;
  if (token) {
    try {
      const p = verifyRoomToken(token);
      if (p.r === room.code || (allowPreviousRound && p.r === room.previousRoomCode)) {
        member = room.members.id(p.m);
      }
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

const timers = new Map();

/** When the room next needs to move on by itself: a revote's timer or a second look's time limit. */
function deadline(room) {
  if (room.status === 'tiebreak') return room.tiebreak?.endsAt || null;
  if (room.status === 'swiping') return room.secondLookEndsAt || null;
  return null;
}

async function saveOutcome(room) {
  if (room.status === 'matched' && room.isModified('winner')) await enrichWinner(room);
  await room.save();
  if (!deadline(room)) {
    clearTimeout(timers.get(room.code));
    timers.delete(room.code);
  }
}

/** The timer and REST callers use the same settlement path under the room lock. */
async function settleExpiredTiebreak(room, io) {
  if (!expireTiebreak(room) && !expireSecondLook(room)) return false;
  await saveOutcome(room);
  io?.to(room.code).emit('room:state', publicRoom(room));
  return true;
}

function scheduleTiebreak(room, io) {
  const due = deadline(room);
  if (!due || timers.has(room.code)) return;
  const { code } = room;
  const delay = Math.max(0, due.getTime() - Date.now());
  const timer = setTimeout(() => {
    withRoomLock(code, async () => {
      if (timers.get(code) !== timer) return;
      timers.delete(code);
      const current = await Room.findOne({ code });
      if (current) {
        await settleExpiredTiebreak(current, io);
        scheduleTiebreak(current, io);
      }
    }).catch((err) => console.error('[tiebreak]', err));
  }, delay);
  timer.unref();
  timers.set(code, timer);
}

async function commit(req, res, room, member, result = {}) {
  await saveOutcome(room);
  scheduleTiebreak(room, req.app.get('io'));
  broadcast(req, room);
  res.json({ room: publicRoom(room), me: member ? privateState(room, member.id) : null, ...result });
}

/** A signed-in person's avatar as plain numbers, copied into the room. */
const plainAvatar = (user) => user.toPublic().avatar || undefined;

async function lobbyDeck(category, filters) {
  const clean = sanitizeFilters(category, filters);
  const { options, source, notice, theatres, theatresNear } = await buildDeck(category, clean);
  if (!options.length) {
    throw httpError(422, 'Nothing matches those filters. Try a bigger radius, a higher price range or fewer restrictions.');
  }
  return { filters: clean, options, source, notice, theatres, theatresNear };
}

async function insertRoom(fields, members, hostMemberId) {
  for (let i = 0; i < 10; i += 1) {
    const room = new Room({ code: randomCode(), ...fields, members });
    room.hostMemberId = hostMemberId ?? room.members[0].id;
    try {
      return await room.save();
    } catch (err) {
      if (err.code !== 11000 || !err.keyPattern?.code) throw err;
    }
  }
  throw new Error('Could not allocate a room code');
}

/** Cuisine and genre are chosen by the lobby vote, never by the host's filters. */
const withoutGroupPick = (category, filters) => ({ ...filters, [category === 'restaurants' ? 'cuisine' : 'genre']: '' });

async function createRoom(user, category, filters) {
  if (!['restaurants', 'movies'].includes(category)) throw httpError(400, 'Choose Restaurants or Movies.');
  const deck = await lobbyDeck(category, withoutGroupPick(category, filters));
  return insertRoom({ category, ...deck }, [
    { userId: user._id, nickname: user.name.slice(0, 24), avatar: plainAvatar(user) },
  ]);
}

function roomEntry(room, memberId) {
  return { room: publicRoom(room), me: privateState(room, memberId), roomToken: signRoomToken(room.code, memberId) };
}

// POST /api/rooms: create a room and its deck. Hosts need an account.
router.post('/', requireUser, async (req, res) => {
  const room = await createRoom(req.user, req.body?.category, req.body?.filters || {});
  res.status(201).json(roomEntry(room, room.hostMemberId));
});

// Preserve the original wizard endpoint for existing clients.
router.post('/preview', requireUser, previewDiscovery);

// GET /api/rooms/:code: room details (plus your own state if you are a member).
router.get('/:code', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const io = req.app.get('io');
    await settleExpiredTiebreak(room, io);
    scheduleTiebreak(room, io);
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
      memberFromRequest(req, room, { required: false, allowPreviousRound: true }) ||
      (req.user && room.members.find((m) => m.userId?.equals(req.user._id) && !m.left));
    if (existing) {
      return res.json(roomEntry(room, existing.id));
    }

    if (room.status !== 'lobby') throw httpError(409, 'This round has already started.');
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
    res.status(201).json(roomEntry(room, member.id));
  });
});

router.post('/:code/ready', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (room.status !== 'lobby') throw httpError(409, 'Ready status can only change in the lobby.');
    const { ready } = req.body || {};
    if (typeof ready !== 'boolean') throw httpError(400, 'Ready must be true or false.');
    if (ready && member.pick == null) {
      throw httpError(409, `Vote for a ${room.category === 'restaurants' ? 'cuisine' : 'genre'} before you mark ready.`);
    }
    member.ready = ready;
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/pick: everyone votes for a cuisine or genre ('' = Anything).
router.post('/:code/pick', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (room.status !== 'lobby') throw httpError(409, 'Votes can only change in the lobby.');
    const { pick } = req.body || {};
    const choices = room.category === 'restaurants' ? CUISINES : Object.keys(GENRES);
    if (pick !== null && pick !== '' && !choices.includes(pick)) {
      throw httpError(400, `Pick one of the ${room.category === 'restaurants' ? 'cuisines' : 'genres'}.`);
    }
    member.pick = pick;
    if (pick === null) member.ready = false; // taking your vote back un-readies you
    await commit(req, res, room, member);
  });
});

const PICK_KEY = { restaurants: 'cuisine', movies: 'genre' };
const DECK_LIMIT = 20;

/**
 * Rebuild the deck from the lobby vote. One winner filters the deck to it; a tie
 * mixes the tied choices evenly. If nothing matches, the host's deck stays.
 */
async function applyGroupPick(room) {
  const result = pickWinners(room);
  if (!result) return;
  room.groupPick = result;
  const key = PICK_KEY[room.category];
  const base = room.toObject().filters;
  if (result.choices.length === 1 && (base[key] || '') === result.choices[0]) return;
  const decks = [];
  for (const choice of result.choices) {
    try {
      decks.push(await lobbyDeck(room.category, { ...base, [key]: choice }));
    } catch (err) {
      if (err.status !== 422) throw err;
    }
  }
  if (!decks.length) {
    room.notice = 'Nothing nearby matched the group’s vote, so you’re swiping the host’s original picks.';
    return;
  }
  const seen = new Set();
  const options = [];
  for (let i = 0; options.length < DECK_LIMIT && decks.some((d) => i < d.options.length); i += 1) {
    for (const d of decks) {
      const o = d.options[i];
      if (o && !seen.has(o.id) && options.length < DECK_LIMIT) {
        seen.add(o.id);
        options.push(o);
      }
    }
  }
  const [first] = decks;
  room.set({
    filters: { ...first.filters, [key]: result.choices.length === 1 ? result.choices[0] : '' },
    options,
    source: first.source,
    notice: first.notice,
    theatres: first.theatres,
    theatresNear: first.theatresNear,
  });
}

router.post('/:code/filters', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'lobby') throw httpError(409, 'Filters can only change in the lobby.');
    const { filters } = req.body || {};
    if (!filters || typeof filters !== 'object' || Array.isArray(filters)) {
      throw httpError(400, 'Send the room filters as an object.');
    }
    const deck = await lobbyDeck(room.category, withoutGroupPick(room.category, filters));
    room.set(deck);
    room.needsFilterEdit = false;
    for (const active of activeMembers(room)) active.ready = false;
    await commit(req, res, room, member);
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
    if (room.needsFilterEdit) throw httpError(409, 'Save the new filters before starting.');
    const members = activeMembers(room);
    if (members.length < 2) throw httpError(409, 'Invite at least one friend before starting.');
    if (members.length > MAX_MEMBERS) throw httpError(409, `Only ${MAX_MEMBERS} people can play at once.`);
    if (members.some((m) => !m.ready)) throw httpError(409, 'Everyone must be ready before starting.');
    await applyGroupPick(room);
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
    const { optionId, value, voteId } = req.body || {};
    if (voteId !== undefined) {
      if (typeof voteId !== 'string' || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/.test(voteId)) {
        throw httpError(400, 'Invalid swipe vote ID.');
      }
      const matchesId = (swipe) => swipe.memberId === member.id && swipe.voteId === voteId;
      const recorded = room.swipes.find(matchesId) || room.undoneSwipes.find(matchesId);
      if (recorded) {
        if (recorded.optionId !== optionId || (recorded.originalValue ?? recorded.value) !== value) {
          throw httpError(409, 'This vote ID was used for a different swipe.');
        }
        return res.json({ room: publicRoom(room), me: privateState(room, member.id) });
      }
    }
    if (room.status !== 'swiping') throw httpError(409, room.status === 'lobby' ? 'Wait for the host to start.' : 'Swiping is over for this round.');
    if (!SWIPE_VALUES.includes(value)) throw httpError(400, 'Unknown swipe.');
    if (!room.options.some((o) => o.id === optionId)) throw httpError(404, 'That card isn’t in this deck.');
    if (vetoedIds(room).has(optionId)) throw httpError(409, 'Someone already vetoed that one.');
    if (room.swipes.some((s) => s.memberId === member.id && s.optionId === optionId)) throw httpError(409, 'You already swiped on that one.');
    const st = memberState(room, member.id);
    if (value === 'super' && st.superUsed) throw httpError(409, 'You’ve already used your Super Like.');
    if (value === 'veto' && st.vetoUsed) throw httpError(409, 'You’ve already used your Veto.');

    room.swipes.push({ voteId: voteId ?? randomUUID(), memberId: member.id, optionId, value, originalValue: value });
    advance(room);
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/second-look  { optionIds: [...] }  ([] = "Fine, they choose")
router.post('/:code/second-look', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (await settleExpiredTiebreak(room, req.app.get('io'))) throw httpError(409, 'The group already went ahead.');
    const ids = Array.isArray(req.body?.optionIds) ? req.body.optionIds.filter((id) => typeof id === 'string') : [];
    if (!answerSecondLook(room, member, ids)) throw httpError(409, 'There’s nothing to look at again.');
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/undo: take back the specified vote if it is still your latest.
router.post('/:code/undo', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (room.status !== 'swiping') throw httpError(409, 'You can only undo while swiping.');
    const { voteId } = req.body || {};
    if (typeof voteId !== 'string' || !voteId.trim()) throw httpError(400, 'Choose the swipe to undo.');

    const idx = room.swipes.findLastIndex((swipe) => swipe.memberId === member.id);
    if (idx === -1 || swipeVoteId(room.swipes[idx]) !== voteId) {
      const stillExists = room.swipes.some((swipe) => swipe.memberId === member.id && swipeVoteId(swipe) === voteId);
      if (stillExists) throw httpError(409, 'Only your latest swipe can be undone.');
      return res.json({ room: publicRoom(room), me: privateState(room, member.id), undoneVoteId: null });
    }
    const [removed] = room.swipes.splice(idx, 1);
    if (removed.voteId) {
      room.undoneSwipes.push({
        memberId: member.id,
        voteId: removed.voteId,
        optionId: removed.optionId,
        value: removed.originalValue ?? removed.value,
      });
    }
    room.secondLookEndsAt = undefined; // someone is swiping again: the result isn't due yet
    await commit(req, res, room, member, { undoneVoteId: voteId });
  });
});

// POST /api/rooms/:code/leave
router.post('/:code/leave', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (await settleExpiredTiebreak(room, req.app.get('io')) || !['lobby', 'swiping', 'tiebreak'].includes(room.status)) {
      throw httpError(409, 'This round has already ended.');
    }
    member.left = true;
    const remaining = activeMembers(room);
    if (member.id === room.hostMemberId && remaining.length) {
      // Prefer someone with an account so rematch still works.
      room.hostMemberId = (remaining.find((m) => m.userId) || remaining[0]).id;
    }
    const wasTiebreak = room.status === 'tiebreak';
    if ((!remaining.length && room.status === 'lobby') ||
        (remaining.length < 2 && (room.status === 'swiping' || wasTiebreak))) {
      room.status = 'closed';
      room.endedAt = new Date();
    } else if (wasTiebreak && activeTiebreakVotes(room).length === remaining.length) {
      resolveTiebreak(room);
    } else {
      advance(room);
    }
    await saveOutcome(room);
    scheduleTiebreak(room, req.app.get('io'));
    await revokeRoomMembership(req.app.get('io'), code, member.id);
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
    decide(room);
    await commit(req, res, room, member);
  });
});

// GET /api/rooms/:code/results: the match, or the ranked Top Picks.
router.get('/:code/results', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const io = req.app.get('io');
    await settleExpiredTiebreak(room, io);
    scheduleTiebreak(room, io);
    if (!isEnded(room)) throw httpError(409, 'Results are ready once everyone has finished swiping.');
    const pub = publicRoom(room);
    const byId = (id) => room.options.find((o) => o.id === id);
    res.json({
      status: room.status,
      winner: pub.winner ? { ...pub.winner, option: byId(pub.winner.optionId) } : null,
      topPicks: pub.topPicks.map((p) => ({ ...p, option: byId(p.optionId) })),
    });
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

// POST /api/rooms/:code/tiebreak: host starts a 30-second vote between two finalists.
router.post('/:code/tiebreak', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (room.status !== 'results') throw httpError(409, 'A tie-breaker can only start from the results screen.');
    if (!startTiebreak(room)) throw httpError(409, 'A tie-breaker needs two Top Picks.');
    await commit(req, res, room, member);
    scheduleTiebreak(room, req.app.get('io'));
  });
});

// POST /api/rooms/:code/tiebreak/vote
router.post('/:code/tiebreak/vote', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    if (await settleExpiredTiebreak(room, req.app.get('io'))) throw httpError(409, 'The tie-breaker is over.');
    if (room.status !== 'tiebreak') throw httpError(409, 'The tie-breaker is over.');
    const { optionId, endsAt } = req.body || {};
    if (!room.tiebreak.endsAt) throw httpError(409, 'A revote has not started.');
    if (endsAt !== undefined && endsAt !== room.tiebreak.endsAt.toISOString()) {
      throw httpError(409, 'This vote is for an earlier tie-breaker.');
    }
    if (!room.tiebreak.optionIds.includes(optionId)) throw httpError(400, 'Vote for one of the finalists.');
    if (room.tiebreak.votes.some((v) => v.memberId === member.id)) throw httpError(409, 'You already voted.');
    room.tiebreak.votes.push({ memberId: member.id, optionId });
    if (activeTiebreakVotes(room).length >= activeMembers(room).length) {
      resolveTiebreak(room);
    }
    await commit(req, res, room, member);
  });
});

// POST /api/rooms/:code/tiebreak/decide  { choice: 'revote' | 'pickle', initial?: boolean }
// The host decides the first step. Any member can act after a stalled runoff.
router.post('/:code/tiebreak/decide', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    const { choice, initial = false } = req.body || {};
    if (!['revote', 'pickle'].includes(choice) || typeof initial !== 'boolean') throw httpError(400, 'Choose revote or pickle.');
    if (room.status !== 'tiebreak' || (initial ? !room.tiebreak.awaitingChoice : !room.tiebreak.stalled)) {
      throw httpError(409, 'Someone already chose.');
    }
    if (initial) requireHost(room, member);
    if (choice === 'revote') revoteAgain(room);
    else pickleDecides(room);
    await commit(req, res, room, member);
    scheduleTiebreak(room, req.app.get('io'));
  });
});

// The previous room token lets a reserved member claim their seat in the next room.
router.post('/:code/rematch', async (req, res) => {
  const code = normCode(req.params.code);
  await withRoomLock(code, async () => {
    const room = await loadRoom(code);
    const member = memberFromRequest(req, room);
    requireHost(room, member);
    if (!isEnded(room) || room.status === 'tiebreak') throw httpError(409, 'Finish this round first.');
    if (room.nextRoomCode) throw httpError(409, 'A new round has already been started.');
    const { mode = 'fresh' } = req.body || {};
    if (!['fresh', 'review', 'preferences'].includes(mode)) throw httpError(400, 'Unknown next round mode.');
    const { category, filters, options, source, notice, theatres, theatresNear } = room.toObject();
    const deck = mode === 'fresh'
      ? await lobbyDeck(category, withoutGroupPick(category, filters))
      : { filters, options, source, notice, theatres, theatresNear };
    const members = activeMembers(room).map(({ _id, userId, nickname, avatar }) => ({ _id, userId, nickname, avatar }));
    const next = await insertRoom({
      category,
      ...deck,
      previousRoomCode: code,
      needsFilterEdit: mode === 'preferences',
    }, members, room.hostMemberId);
    room.nextRoomCode = next.code;
    await room.save();
    broadcast(req, room);
    req.app.get('io')?.to(room.code).emit('room:rematch', { code: next.code });
    res.status(201).json(roomEntry(next, next.hostMemberId));
  });
});

export default router;
