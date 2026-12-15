import { useEffect, useState } from 'react';
import { OptionArt, OptionFacts } from '../../components/OptionCard.jsx';
import { Button } from '../../components/ui.jsx';

function useCountdown(endsAt) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(endsAt) - Date.now()));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, new Date(endsAt) - Date.now())), 250);
    return () => clearInterval(t);
  }, [endsAt]);
  return Math.ceil(left / 1000);
}

function Revote({ room, me, derived, act, refresh }) {
  const seconds = useCountdown(room.tiebreak.endsAt);
  const [voting, setVoting] = useState(null);
  // A new revote round arrives over the live connection, which doesn't carry your own vote,
  // so the last vote we know of is from the round before. Ignore it until a fresh read lands.
  const [round, setRound] = useState(room.tiebreak.endsAt);
  const [staleVote, setStaleVote] = useState(me.tiebreakVote);
  if (round !== room.tiebreak.endsAt) {
    setRound(room.tiebreak.endsAt);
    setVoting(null);
    setStaleVote(me.tiebreakVote);
  }
  useEffect(() => {
    if (staleVote) void refresh().finally(() => setStaleVote(null));
  }, [staleVote, refresh]);
  const myVote = (staleVote ? null : me.tiebreakVote) || voting;
  const { round: roundNumber, optionIds, swipeSummary } = room.tiebreak;
  const noSharedRestaurant = room.category === 'restaurants' && swipeSummary?.noSharedPick;
  const sharedMovies = room.category === 'movies' && swipeSummary
    ? swipeSummary.finalists.filter(({ likedBy }) => likedBy === swipeSummary.memberCount).length
    : 0;
  let heading = 'It’s a tie! Revote';
  let instructions = swipeSummary
    ? 'These options earned the same score. Tap your favorite, one vote each.'
    : 'Tap your favorite finalist. One vote each.';
  if (roundNumber > 1) {
    heading = `Still tied! Revote ${roundNumber}`;
  } else if (noSharedRestaurant) {
    heading = 'No shared pick';
    instructions = 'You liked different restaurants. Vote for one finalist.';
  } else if (sharedMovies >= 2) {
    heading = `You agreed on ${sharedMovies} movies`;
    instructions = 'Vote for the one you want to watch.';
  }

  // If the timer ran out and no live update arrived, re-fetch (the server settles expired votes on read).
  useEffect(() => {
    if (seconds > 0) return undefined;
    void refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [seconds, refresh]);

  const vote = async (optionId) => {
    if (myVote || seconds === 0) return;
    setVoting(optionId);
    const res = await act('/tiebreak/vote', { optionId, endsAt: room.tiebreak.endsAt });
    if (!res) setVoting(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="text-center">
        <p
          className={`mx-auto mb-2 flex h-20 w-20 items-center justify-center rounded-full text-3xl font-bold tabular-nums text-canvas ${
            seconds <= 5 ? 'bg-red-400' : 'bg-pickle-500'
          }`}
          aria-label={`${seconds} seconds left`}
          role="timer"
        >
          {seconds}
        </p>
        <h1 className="text-title">{heading}</h1>
        <p className="text-label-3" role="status" aria-live="polite">
          {myVote
            ? `Vote locked in. ${room.tiebreak.voteCount} of ${room.members.length} voted.`
            : instructions}
        </p>
      </div>
      <div className={`grid gap-4 sm:grid-cols-2 ${optionIds.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {optionIds.map((id) => {
          const o = derived.optionById(id);
          const chosen = myVote === id;
          const support = swipeSummary?.finalists.find(({ optionId }) => optionId === id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => vote(id)}
              disabled={Boolean(myVote) || seconds === 0}
              aria-pressed={chosen}
              className={`overflow-hidden rounded-3xl bg-surface text-left shadow-sm ring-4 transition-[box-shadow,opacity,transform] duration-150 ease-out active:scale-[0.98] ${
                chosen ? 'ring-pickle-500' : 'ring-transparent hover:ring-pickle-200'
              } ${myVote && !chosen ? 'opacity-50' : ''}`}
            >
              <OptionArt option={o} className="h-36 w-full" />
              <div className="space-y-1 p-4">
                <p className="font-bold">{o.title}</p>
                <OptionFacts option={o} category={room.category} />
                {support && <p className="text-sm text-label-2">Liked by {support.likedBy} of {swipeSummary.memberCount}</p>}
                {chosen && <p className="pt-1 text-sm font-bold text-pickle-700">✓ Your vote</p>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Still tied after a revote: the clock stops and anyone can revote again or hand it to Pickle. */
function Stalled({ room, derived, act }) {
  const [busy, setBusy] = useState(null);
  const ids = room.tiebreak.optionIds;
  const choose = async (choice) => {
    setBusy(choice);
    await act('/tiebreak/decide', { choice });
    setBusy(null);
  };
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-title">Still tied</h1>
        <p className="text-label-2" role="status">
          {room.tiebreak.round} revotes and you’re still split. Try once more, or let Pickle pick for you.
        </p>
      </div>
      <div className={`grid grid-cols-2 gap-3 sm:gap-4 ${ids.length > 2 ? 'lg:grid-cols-3' : ''}`}>
        {ids.map((id) => {
          const o = derived.optionById(id);
          return (
            <div key={id} className="overflow-hidden rounded-3xl bg-surface text-left ring-1 ring-line">
              <OptionArt option={o} className="h-24 w-full sm:h-36" />
              <div className="space-y-1 p-3 sm:p-4">
                <p className="font-bold">{o.title}</p>
                <OptionFacts option={o} category={room.category} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
        <Button variant="secondary" size="lg" onClick={() => choose('revote')} loading={busy === 'revote'} disabled={Boolean(busy)}>
          Revote again
        </Button>
        <Button size="lg" onClick={() => choose('pickle')} loading={busy === 'pickle'} disabled={Boolean(busy)}>
          Let Pickle pick
        </Button>
      </div>
      <p className="text-center text-sm text-label-3">
        {room.category === 'restaurants'
          ? 'Pickle picks the one that’s open now, then the closer one, then the better rated. If nothing settles it, it flips a coin.'
          : 'Pickle picks the better-rated film. If they’re about even, it flips a coin.'}
      </p>
    </div>
  );
}

export default function Tiebreak(props) {
  return props.room.tiebreak.stalled ? <Stalled {...props} /> : <Revote {...props} />;
}
