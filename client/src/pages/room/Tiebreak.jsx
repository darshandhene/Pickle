import { useEffect, useState } from 'react';
import { OptionArt, OptionFacts } from '../../components/OptionCard.jsx';

function useCountdown(endsAt) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(endsAt) - Date.now()));
  useEffect(() => {
    const t = setInterval(() => setLeft(Math.max(0, new Date(endsAt) - Date.now())), 250);
    return () => clearInterval(t);
  }, [endsAt]);
  return Math.ceil(left / 1000);
}

export default function Tiebreak({ room, me, derived, act, refresh }) {
  const seconds = useCountdown(room.tiebreak.endsAt);
  const [voting, setVoting] = useState(null);
  const myVote = me.tiebreakVote || voting;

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
        <h1 className="text-title">{room.tiebreak.round > 1 ? `Still tied! Revote ${room.tiebreak.round}` : 'It’s a tie! Revote'}</h1>
        <p className="text-label-3" role="status" aria-live="polite">
          {myVote
            ? `Vote locked in. ${room.tiebreak.voteCount} of ${room.members.length} voted.`
            : `${room.tiebreak.optionIds.length} options got the same votes. Tap your favorite, one vote each.`}
        </p>
      </div>
      <div className={`grid gap-4 sm:grid-cols-2 ${room.tiebreak.optionIds.length > 2 ? "lg:grid-cols-3" : ""}`}>
        {room.tiebreak.optionIds.map((id) => {
          const o = derived.optionById(id);
          const chosen = myVote === id;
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
                {chosen && <p className="pt-1 text-sm font-bold text-pickle-700">✓ Your vote</p>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
