import { createHash, randomInt } from 'node:crypto';

// Pure game logic for a room. Every function takes a Room document and
// either reads it or mutates it in memory; callers save().

export const SWIPE_VALUES = ['like', 'dislike', 'super', 'veto'];
export const TIEBREAK_SECONDS = 30;
export const SECOND_LOOK_SECONDS = 60;
const SECOND_LOOK_CARDS = 6;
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

function rankedOptions(room) {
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
    .sort((a, b) => b.score - a.score || b.approval - a.approval || b.rating - a.rating);
}

/** Ranked options with at least one Like or Super Like. */
export function topPicks(room, limit = 5) {
  return rankedOptions(room)
    .filter((pick) => pick.score > 0)
    .slice(0, limit)
    .map(({ rating, ...rest }) => rest);
}

export function setWinner(room, optionId, reason, extra = {}) {
  room.status = 'matched';
  room.winner = { optionId, reason, ...extra };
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
  if (!active.every((m) => memberState(room, m.id).finished)) {
    room.secondLookEndsAt = undefined;
    return null;
  }
  if (pendingSecondLook(room).length) {
    if (!room.secondLookEndsAt) room.secondLookEndsAt = new Date(Date.now() + SECOND_LOOK_SECONDS * 1000);
    return null;
  }
  room.secondLookEndsAt = undefined;
  return decide(room);
}

/** The cards the others liked, best first: what someone without an eligible Like gets to review. */
export function secondLookCards(room) {
  return topPicks(room, SECOND_LOOK_CARDS).map((p) => p.optionId);
}

/**
 * People who finished without an eligible Like, while others liked an eligible card.
 * Their silence would hand the decision to the rest, so they get one second look first.
 */
export function pendingSecondLook(room) {
  if (room.status !== 'swiping') return [];
  const members = activeMembers(room);
  const vetoed = vetoedIds(room);
  const eligible = new Set(room.options.filter((option) => !vetoed.has(option.id)).map((option) => option.id));
  const membersWithLikes = new Set(
    room.swipes
      .filter((swipe) => eligible.has(swipe.optionId) && (swipe.value === 'like' || swipe.value === 'super'))
      .map((swipe) => swipe.memberId),
  );
  if (!members.some((member) => membersWithLikes.has(member.id))) return [];
  return members.filter(
    (member) => !member.secondLookDone && !membersWithLikes.has(member.id) && memberState(room, member.id, vetoed).finished,
  );
}

/** Second look answered: turn the chosen cards into likes ([] = "Fine, they choose"), then move on. */
export function answerSecondLook(room, member, optionIds = []) {
  if (!pendingSecondLook(room).some((m) => m.id === member.id)) return false;
  const allowed = new Set(secondLookCards(room));
  for (const swipe of room.swipes) {
    if (swipe.memberId === member.id && allowed.has(swipe.optionId) && optionIds.includes(swipe.optionId) && swipe.value === 'dislike') {
      swipe.value = 'like';
    }
  }
  member.secondLookDone = true;
  advance(room);
  return true;
}

/** Nobody answered in time: the group goes ahead with the votes it has. */
export function expireSecondLook(room) {
  if (room.status !== 'swiping' || !room.secondLookEndsAt || room.secondLookEndsAt > new Date()) return false;
  for (const m of pendingSecondLook(room)) m.secondLookDone = true;
  room.secondLookEndsAt = undefined;
  advance(room);
  return true;
}

/**
 * Majority rules: the option with the most yes votes (Super Likes count double)
 * wins. If several share the top score, the host chooses how to break the tie.
 * If nobody liked anything, the room shows the empty results screen.
 */
export function decide(room) {
  room.endedAt = new Date();
  const ranked = rankedOptions(room);
  if (!ranked[0]?.score) {
    room.status = 'results';
    return 'results';
  }
  const leaders = ranked.filter((p) => p.score === ranked[0].score);
  if (leaders.length === 1) {
    setWinner(room, leaders[0].optionId, 'majority');
    return 'matched';
  }
  const memberCount = activeMembers(room).length;
  room.status = 'tiebreak';
  room.tiebreak = {
    optionIds: leaders.map((pick) => pick.optionId),
    round: 1,
    awaitingChoice: true,
    votes: [],
    swipeSummary: {
      noSharedPick: memberCount === 2 && !ranked.some((pick) => pick.likes + pick.supers === memberCount),
      memberCount,
      score: leaders[0].score,
      finalists: leaders.map((pick) => ({ optionId: pick.optionId, likedBy: pick.likes + pick.supers })),
      otherOptions: ranked.slice(leaders.length).map((pick) => ({
        optionId: pick.optionId,
        score: pick.score,
        likedBy: pick.likes + pick.supers,
      })),
    },
  };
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
  const finalists = leaders.length >= 2 ? leaders : picks.slice(0, 2);
  startRevote(room, finalists.map((p) => p.optionId), 1);
  return true;
}

export function activeTiebreakVotes(room) {
  const active = new Set(activeMembers(room).map((member) => member.id));
  return room.tiebreak.votes.filter((vote) => active.has(vote.memberId));
}

export function resolveTiebreak(room) {
  if (room.status !== 'tiebreak' || !room.tiebreak.endsAt) return;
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
  const round = room.tiebreak.round || 1;
  if (tied.length > 1 && round === 1) {
    // Still tied: one automatic revote between just the options that shared the most votes.
    startRevote(room, tied, 2);
    return;
  }
  if (tied.length > 1) {
    // Tied again: stop the clock and let the group choose to revote or let Pickle pick.
    room.tiebreak = { optionIds: tied, round, stalled: true, votes: [] };
    return;
  }
  setWinner(room, tied[0], 'tiebreak');
}

const CLEAR_DISTANCE_KM = 0.5; // about a third of a mile
const CLEAR_RATING = 0.3;

/** The one option that beats every other by at least `margin` on `value` (higher is better), if any. */
function clearLeader(options, value, margin) {
  const scored = options.filter((o) => Number.isFinite(value(o))).sort((a, b) => value(b) - value(a));
  if (scored.length !== options.length || scored.length < 2) return null;
  return value(scored[0]) - value(scored[1]) >= margin ? scored[0] : null;
}

/**
 * "Let Pickle pick": settle a score tie or a stalled revote with a practical reason when there is a clear one
 * (the only one open, clearly closer, clearly better rated), otherwise a coin flip.
 */
export function pickleDecides(room, random = Math.random) {
  if (room.status !== 'tiebreak' || !(room.tiebreak?.awaitingChoice || room.tiebreak?.stalled)) return false;
  const between = [...room.tiebreak.optionIds];
  let pool = between.map((id) => room.options.find((o) => o.id === id)).filter(Boolean);
  let why = null;
  let winner = null;
  if (room.category === 'restaurants') {
    const open = pool.filter((o) => o.openNow === true);
    if (open.length === 1) [winner, why] = [open[0], 'open'];
    else if (open.length > 1) pool = open;
    if (!winner) {
      const closest = clearLeader(pool, (o) => (o.distanceKm == null ? NaN : -o.distanceKm), CLEAR_DISTANCE_KM);
      if (closest) [winner, why] = [closest, 'closer'];
    }
  }
  if (!winner) {
    const best = clearLeader(pool, (o) => (o.rating == null ? NaN : o.rating), CLEAR_RATING);
    if (best) [winner, why] = [best, 'rating'];
  }
  if (!winner) [winner, why] = [pool[Math.floor(random() * pool.length)], 'coin'];
  setWinner(room, winner.id, 'pickle', { between, why });
  return true;
}

/** "Revote again" on a stalled tie: a fresh timed round between the same finalists. */
export function revoteAgain(room) {
  if (room.status === 'tiebreak' && room.tiebreak.awaitingChoice) {
    const { optionIds, swipeSummary } = room.tiebreak.toObject ? room.tiebreak.toObject() : room.tiebreak;
    startRevote(room, optionIds);
    room.tiebreak.swipeSummary = swipeSummary;
    return true;
  }
  if (room.status !== 'tiebreak' || !room.tiebreak?.stalled) return false;
  startRevote(room, [...room.tiebreak.optionIds], (room.tiebreak.round || 1) + 1);
  return true;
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

/**
 * Every choice anyone voted for goes into the deck, so nobody's pick is dropped.
 * Most-voted first; the final winner is still decided by the swipes.
 */
export function pickWinners(room) {
  const { counts, voted } = pickTally(room);
  if (!voted) return null;
  const choices = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  return { choices, votes: counts[choices[0]], voted };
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
    secondLook: (() => {
      const pending = pendingSecondLook(room);
      return pending.length && room.secondLookEndsAt
        ? { memberIds: pending.map((m) => m.id), optionIds: secondLookCards(room), endsAt: room.secondLookEndsAt }
        : null;
    })(),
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
          between: room.winner.between?.length ? room.winner.between : null,
          why: room.winner.why || null,
          yesBy: members
            .filter((m) => room.swipes.some((sw) => sw.memberId === m.id && sw.optionId === room.winner.optionId && ['like', 'super'].includes(sw.value)))
            .map((m) => ({ id: m.id, nickname: m.nickname })),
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
            endsAt: room.tiebreak.endsAt || null,
            stalled: Boolean(room.tiebreak.stalled),
            awaitingChoice: Boolean(room.tiebreak.awaitingChoice),
            voteCount: activeTiebreakVotes(room).length,
            swipeSummary: room.tiebreak.swipeSummary ?? null,
          }
        : null,
  };
}

export function swipeVoteId(swipe) {
  if (swipe.voteId) return swipe.voteId;
  // A legacy vote has no stored ID. Its identity survives hydration and value changes.
  const identity = JSON.stringify([swipe.memberId, swipe.optionId, swipe.at]);
  return `legacy-${createHash('sha256').update(identity).digest('hex')}`;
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
    swipes: memberSwipes(room, memberId).map((s) => ({ optionId: s.optionId, value: s.value, voteId: swipeVoteId(s) })),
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
