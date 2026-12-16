import SwipeDeck from '../../components/SwipeDeck.jsx';
import { Avatar } from '../../components/ui.jsx';

export function GroupProgress({ room }) {
  const { finished, total } = room.progress;
  const preview = room.members.slice(0, 6);
  const remaining = total - preview.length;
  return (
    <div className="flex items-center justify-center gap-3" role="status" aria-live="polite">
      <div className="flex -space-x-2" aria-hidden="true">
        {preview.map((m) => (
          <Avatar key={m.id} name={m.nickname} avatar={m.avatar} size="sm" />
        ))}
        {remaining > 0 && <span className="z-10 grid h-7 min-w-7 place-items-center rounded-full bg-surface-2 px-1 text-xs font-semibold ring-1 ring-line">+{remaining}</span>}
      </div>
      <p className="text-sm font-semibold text-label-2">
        {finished} of {total} {total === 1 ? 'person' : 'friends'} finished
      </p>
    </div>
  );
}

export default function Swiping({ room, derived, swipe, undo }) {
  const { remaining, deckTotal } = derived;
  const position = deckTotal - remaining.length + 1;
  return (
    <div className="space-y-4">
      <div className="mx-auto flex max-w-sm items-center gap-3">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-label="Your progress through the deck"
          aria-valuemin={1}
          aria-valuemax={deckTotal}
          aria-valuenow={position}
        >
          <div className="h-full origin-left rounded-full bg-pickle-500 transition-transform duration-200 ease-out" style={{ transform: `scaleX(${(position - 1) / deckTotal})` }} />
        </div>
        <span className="text-xs font-semibold text-label-3 tabular-nums">
          {position}/{deckTotal}
        </span>
      </div>
      <GroupProgress room={room} />
      <SwipeDeck
        cards={remaining}
        total={deckTotal}
        category={room.category}
        onSwipe={swipe}
        onUndo={undo}
        canUndo={derived.canUndo}
        superUsed={derived.superUsed}
        vetoUsed={derived.vetoUsed}
      />
    </div>
  );
}
