import { useEffect, useState } from 'react';
import { OptionArt, OptionFacts } from '../../components/OptionCard.jsx';
import { Button } from '../../components/ui.jsx';

function useSecondsLeft(endsAt) {
  const left = () => Math.max(0, Math.ceil((new Date(endsAt) - Date.now()) / 1000));
  const [s, setS] = useState(left);
  useEffect(() => {
    const t = setInterval(() => setS(left()), 500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);
  return s;
}

/**
 * You have no Likes among the remaining options. Before the result,
 * one look at their likes: pick any you could live with, or let them choose.
 */
export default function SecondLook({ room, me, derived, act, refresh }) {
  const { optionIds, endsAt } = room.secondLook;
  const seconds = useSecondsLeft(endsAt);
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(null);
  const others = room.category === 'movies' ? 'movies' : 'places';
  const likes = me.swipes.filter(({ value }) => value === 'like' || value === 'super');
  const onlyLikeVetoed = likes.length === 1 && room.vetoed.includes(likes[0].optionId);

  // Time's up: the server moves the group on; fetch in case the live update is late.
  useEffect(() => {
    if (seconds > 0) return undefined;
    void refresh();
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [seconds, refresh]);

  const toggle = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const send = async (ids, which) => {
    setBusy(which);
    await act('/second-look', { optionIds: ids });
    setBusy(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-title">Take a second look</h1>
        {onlyLikeVetoed && <p className="text-label-2">Your only like was vetoed.</p>}
        <p className="text-label-2">
          These are the {others} the others liked. Tap any you could live with, or let them choose.
        </p>
        <p className="text-sm text-label-3 tabular-nums" role="timer" aria-live="off">
          {seconds > 0 ? `${seconds}s left before the group goes ahead` : 'Going ahead…'}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3" role="group" aria-label="What the others liked">
        {optionIds.map((id) => {
          const o = derived.optionById(id);
          if (!o) return null;
          const on = chosen.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(id)}
              disabled={Boolean(busy) || seconds === 0}
              className={`overflow-hidden rounded-3xl bg-surface text-left ring-4 transition-[transform,box-shadow] duration-150 ease-out active:scale-[0.98] ${
                on ? 'ring-pickle-500' : 'ring-transparent hover:ring-pickle-200'
              }`}
            >
              <OptionArt option={o} className="h-24 w-full sm:h-32" />
              <div className="space-y-1 p-3 sm:p-4">
                <p className="font-bold">{o.title}</p>
                <OptionFacts option={o} category={room.category} />
                {on && <p className="pt-1 text-sm font-bold text-pickle-700">✓ I could live with this</p>}
              </div>
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row-reverse sm:justify-center">
        <Button size="lg" onClick={() => send(chosen, 'count')} loading={busy === 'count'} disabled={!chosen.length || Boolean(busy) || seconds === 0}>
          {chosen.length > 1 ? `Count these ${chosen.length}` : 'Count this one'}
        </Button>
        <Button variant="secondary" size="lg" onClick={() => send([], 'skip')} loading={busy === 'skip'} disabled={Boolean(busy) || seconds === 0}>
          Fine, they choose
        </Button>
      </div>
    </div>
  );
}
