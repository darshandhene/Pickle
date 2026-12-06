import { randomInt } from 'node:crypto';

// Pure game logic for a room. Every function takes a Room document and
// either reads it or mutates it in memory; callers save().

export const SWIPE_VALUES = ['like', 'dislike', 'super', 'veto'];
export const TIEBREAK_SECONDS = 30;
export const MAX_MEMBERS = 8;
const ENDED = new Set(['results', 'tiebreak', 'matched', 'closed']);

export const isEnded = (room) => ENDED.has(room.status);

export function activeMembers(room) {
  return room.members.filter((m) => !m.left);
}

export function vetoedIds(room) {
  const active = new Set(activeMembers(room).map((member) => member.id));
  return new Set(room.swipes.filter((swipe) => swipe.value === 'veto' && active.has(swipe.memberId)).map((swipe) => swipe.optionId));
}

export function memberSwipes(room, memberId) {
  return room.swipes.filter((s) => s.memberId === memberId);
}

export function memberState(room, memberId, vetoed = vetoedIds(room)) {
  const mine = memberSwipes(room, memberId);
  const swiped = new Set(mine.map((s) => s.optionId));
  const remaining = room.options.filter((o) => !vetoed.has(o.id) && !swiped.has(o.id)).length;
  return {
    remaining,
    finished: remaining === 0,
    superUsed: mine.some((s) => s.value === 'super'),
    vetoUsed: mine.some((s) => s.value === 'veto'),
  };
}

/** Likes per option, counting only members still in the room. */
function tally(room) {
  const vetoed = vetoedIds(room);
  const active = new Set(activeMembers(room).map((m) => m.id));
  const counts = new Map(room.options.map((o) => [o.id, { likes: 0, supers: 0 }]));
  for (const s of room.swipes) {
    if (!active.has(s.memberId)) continue;
    const t = counts.get(s.optionId);
    if (!t) continue;
    if (s.value === 'like') t.likes += 1;
    if (s.value === 'super') t.supers += 1;
  }
  return { counts, vetoed, activeCount: active.size };
}

/** An option everyone still in the room has liked (or Super Liked). */
export function findUnanimous(room) {
  const { counts, vetoed, activeCount } = tally(room);
  if (activeCount === 0) return null;
  let best = null;
  for (const o of room.options) {
    if (vetoed.has(o.id)) continue;
    const t = counts.get(o.id);
    if (t.likes + t.supers === activeCount) {
      const score = t.likes + 2 * t.supers;
      if (!best || score > best.score) best = { optionId: o.id, score };
    }
  }
  return best;
}

/** Ranked list used when there is no unanimous match. Super Likes count double. */
export function topPicks(room, limit = 5) {
  const { counts, vetoed, activeCount } = tally(room);
  return room.options
    .filter((o) => !vetoed.has(o.id))
    .map((o) => {
      const t = counts.get(o.id);
      return {
        optionId: o.id,
        likes: t.likes,
        supers: t.supers,
        score: t.likes + 2 * t.supers,
        approval: activeCount ? Math.round(((t.likes + t.supers) / activeCount) * 100) : 0,
        rating: o.rating ?? 0,
      };
    })
    .filter((pick) => pick.score > 0)
    .sort((a, b) => b.score - a.score || b.approval - a.approval || b.rating - a.rating)
    .slice(0, limit)
    .map(({ rating, ...rest }) => rest);
}

export function setWinner(room, optionId, reason) {
  room.status = 'matched';
  room.winner = { optionId, reason };
  room.endedAt = new Date();
}

/**
 * Move a swiping room forward after any change. Everyone swipes the whole deck;
 * once the last person finishes, the majority decides (ties go to a revote).
 * Returns the new status or null.
 */
export function advance(room) {
  if (room.status !== 'swiping') return null;
  const active = activeMembers(room);
  if (active.length === 0) {
    room.status = 'closed';
    room.endedAt = new Date();
    return 'closed';
  }
  if (active.every((m) => memberState(room, m.id).finished)) return decide(room);
  return null;
}

export const MAX_REVOTE_ROUNDS = 3;
const MAX_FINALISTS = 6;

/**
 * Majority rules: the option with the most yes votes (Super Likes count double)
 * wins. If several share the top score, everyone revotes between just those.
 * If nobody liked anything, the room shows the empty results screen.
 */
export function decide(room) {
  room.endedAt = new Date();
  const ranked = topPicks(room, room.options.length);
  if (!ranked.length) {
    room.status = 'results';
    return 'results';
  }
  const leaders = ranked.filter((p) => p.score === ranked[0].score);
  if (leaders.length === 1) {
    setWinner(room, leaders[0].optionId, 'majority');
    return 'matched';
  }
  startRevote(room, leaders.slice(0, MAX_FINALISTS).map((p) => p.optionId), 1);
  return 'tiebreak';
}

export function startRevote(room, optionIds, round = 1) {
  room.status = 'tiebreak';
  room.tiebreak = {
    optionIds,
    round,
    endsAt: new Date(Date.now() + TIEBREAK_SECONDS * 1000),
    votes: [],
  };
}

/** Host-started revote from the results screen: everyone tied at the top, or the top two. */
export function startTiebreak(room) {
  const picks = topPicks(room, room.options.length);
  if (picks.length < 2) return false;
  const leaders = picks.filter((p) => p.score === picks[0].score);
  const finalists = leaders.length >= 2 ? leaders.slice(0, MAX_FINALISTS) : picks.slice(0, 2);
  startRevote(room, finalists.map((p) => p.optionId), 1);
  return true;
}

export function activeTiebreakVotes(room) {
  const active = new Set(activeMembers(room).map((member) => member.id));
  return room.tiebreak.votes.filter((vote) => active.has(vote.memberId));
}

export function resolveTiebreak(room) {
  if (room.status !== 'tiebreak') return;
  const ids = room.tiebreak.optionIds;
  const submitted = activeTiebreakVotes(room).filter((vote) => ids.includes(vote.optionId));
  if (!submitted.length) {
    room.status = 'results';
    room.tiebreak = { noVotes: true };
    return;
  }
  const counts = new Map(ids.map((id) => [id, 0]));
  for (const vote of submitted) counts.set(vote.optionId, counts.get(vote.optionId) + 1);
  const most = Math.max(...counts.values());
  const tied = ids.filter((id) => counts.get(id) === most);
  if (tied.length > 1 && (room.tiebreak.round || 1) < MAX_REVOTE_ROUNDS) {
    // Still tied: revote between just the options that shared the most votes.
    startRevote(room, tied, (room.tiebreak.round || 1) + 1);
    return;
  }
  // One clear winner, or still tied after the last round: the higher-ranked
  // option from swiping wins (finalists are stored in that order).
  setWinner(room, tied[0], 'tiebreak');
}

/** Resolve a tie-breaker whose timer ran out (e.g. after a server restart). */
export function expireTiebreak(room) {
  if (room.status === 'tiebreak' && room.tiebreak?.endsAt && room.tiebreak.endsAt <= new Date()) {
    resolveTiebreak(room);
    return true;
  }
  return false;
}

/** Lobby votes on cuisine or genre: '' means "Anything". Members who haven't voted are skipped. */
export function pickTally(room) {
  const counts = {};
  let voted = 0;
  for (const m of activeMembers(room)) {
    if (m.pick == null) continue;
    voted += 1;
    counts[m.pick] = (counts[m.pick] || 0) + 1;
  }
  return { counts, voted };
}

/** The choice(s) with the most votes: one winner, or every choice tied for first. */
export function pickWinners(room) {
  const { counts, voted } = pickTally(room);
  if (!voted) return null;
  const most = Math.max(...Object.values(counts));
  return { choices: Object.keys(counts).filter((c) => counts[c] === most), votes: most, voted };
}

/** Shared state broadcast to everyone in the room. Never reveals who voted what. */
export function publicRoom(room) {
  const vetoed = vetoedIds(room);
  const members = activeMembers(room);
  const showScores = isEnded(room) && room.status !== 'closed';
  const winnerOption = room.winner?.optionId
    ? room.options.find((o) => o.id === room.winner.optionId)
    : null;
  return {
    code: room.code,
    revision: room.revision ?? 0,
    category: room.category,
    filters: room.filters,
    source: room.source,
    notice: room.notice || null,
    theatresNear: room.theatresNear || null,
    theatres: room.theatres || [],
    status: room.status,
    hostMemberId: room.hostMemberId,
    createdAt: room.createdAt,
    startedAt: room.startedAt || null,
    endedAt: room.endedAt || null,
    nextRoomCode: room.nextRoomCode || null,
    needsFilterEdit: Boolean(room.needsFilterEdit),
    picks: room.status === 'lobby' ? pickTally(room) : null,
    groupPick: room.groupPick?.choices?.length ? room.groupPick : null,
    tiebreakNoVotes: room.status === 'results' && Boolean(room.tiebreak?.noVotes),
    progress: {
      finished: members.filter((member) => memberState(room, member.id, vetoed).finished).length,
      total: members.length,
    },
    members: members.map((member) => ({
      id: member.id,
      nickname: member.nickname,
      avatar: member.avatar || null,
      isGuest: !member.userId,
      ready: Boolean(member.ready),
      isHost: member.id === room.hostMemberId,
    })),
    options: room.options.map((o) => (o.toObject ? o.toObject() : o)),
    vetoed: [...vetoed],
    winner: winnerOption
      ? {
          optionId: room.winner.optionId,
          reason: room.winner.reason,
          yes: room.swipes.filter((sw) => sw.optionId === room.winner.optionId && ['like', 'super'].includes(sw.value) && members.some((m) => m.id === sw.memberId)).length,
          of: members.length,
        }
      : null,
    topPicks: showScores ? topPicks(room) : [],
    tiebreak:
      room.status === 'tiebreak'
        ? {
            optionIds: room.tiebreak.optionIds,
            round: room.tiebreak.round || 1,
            endsAt: room.tiebreak.endsAt,
            voteCount: activeTiebreakVotes(room).length,
          }
        : null,
  };
}

/** The caller's own view: their swipes and which power-ups they have left. */
export function privateState(room, memberId) {
  const member = room.members.id(memberId);
  if (!member || member.left) return null;
  const st = memberState(room, memberId);
  return {
    id: member.id,
    nickname: member.nickname,
    isHost: member.id === room.hostMemberId,
    swipes: memberSwipes(room, memberId).map((s) => ({ optionId: s.optionId, value: s.value })),
    superUsed: st.superUsed,
    vetoUsed: st.vetoUsed,
    finished: st.finished,
    pick: member.pick ?? null,
    tiebreakVote: room.tiebreak?.votes?.find((v) => v.memberId === memberId)?.optionId || null,
  };
}

// --- Per-room lock -----------------------------------------------------------
// Several people swipe at once. Every write to a room runs through this queue
// so read-modify-save never interleaves (single API instance).
const locks = new Map();

export function withRoomLock(code, fn) {
  const prev = locks.get(code) || Promise.resolve();
  const run = prev.then(() => fn());
  const tail = run.catch(() => {});
  locks.set(code, tail);
  tail.then(() => {
    if (locks.get(code) === tail) locks.delete(code);
  });
  return run;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return out;
}
