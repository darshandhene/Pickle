import SwipeDeck from '../../components/SwipeDeck.jsx';
import { Avatar } from '../../components/ui.jsx';

export function GroupProgress({ room, me }) {
  const done = room.members.filter((m) => m.finished).length;
  return (
    <div className="flex items-center justify-center gap-3" role="status" aria-live="polite">
      <div className="flex -space-x-2" aria-hidden="true">
        {room.members.slice(0, 6).map((m) => (
          <Avatar key={m.id} name={m.nickname} avatar={m.avatar} done={m.finished} size="sm" />
        ))}
      </div>
      <p className="text-sm font-semibold text-label-2">
        {done} of {room.members.length} {room.members.length === 1 ? 'person' : 'friends'} done swiping
      </p>
    </div>
  );
}

export default function Swiping({ room, me, derived, swipe, undo }) {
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
      <GroupProgress room={room} me={me} />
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
