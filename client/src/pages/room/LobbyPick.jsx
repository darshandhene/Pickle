import { useState } from 'react';
import { Card, Chip } from '../../components/ui.jsx';
import { CUISINES, GENRES } from '../../lib/constants.js';

/**
 * Everyone in the lobby votes for a cuisine or genre. When the host starts,
 * the choice with the most votes sets the deck; a tie mixes the tied choices.
 */
export default function LobbyPick({ room, me, act }) {
  const restaurants = room.category === 'restaurants';
  const choices = restaurants ? CUISINES : GENRES;
  const { counts = {}, voted = 0 } = room.picks || {};
  const [saving, setSaving] = useState(null);
  const mine = saving ?? me.pick;

  const vote = async (pick) => {
    if (saving !== null) return;
    const next = mine === pick ? null : pick; // tap again to take your vote back
    setSaving(next);
    await act('/pick', { pick: next });
    setSaving(null);
  };

  const most = Math.max(0, ...Object.values(counts));
  const leaders = Object.keys(counts).filter((c) => counts[c] === most);
  const name = (c) => (c === '' ? 'Anything' : c);
  let summary = `No votes yet. Pick the ${restaurants ? 'food' : 'kind of movie'} you’re in the mood for.`;
  if (voted) {
    summary =
      leaders.length === 1
        ? `${name(leaders[0])} is winning with ${most} of ${voted} vote${voted === 1 ? '' : 's'}.`
        : `Tied between ${leaders.map(name).join(' and ')}. A tie mixes them in one deck.`;
  }

  return (
    <Card className="md:col-span-2">
      <h2 className="text-3xl">{restaurants ? 'What’s everyone craving?' : 'What’s everyone in the mood for?'}</h2>
      <p className="mt-1 text-sm text-label-3">
        Everyone gets one vote. The {restaurants ? 'cuisine' : 'genre'} with the most votes sets the deck when swiping starts.
      </p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={restaurants ? 'Vote for a cuisine' : 'Vote for a genre'}>
        {['', ...choices].map((c) => (
          <Chip key={c || 'any'} selected={mine === c} onClick={() => vote(c)} disabled={saving !== null}>
            {name(c)}
            {counts[c] ? <span className="ml-1.5 tabular-nums opacity-70">{counts[c]}</span> : null}
          </Chip>
        ))}
      </div>
      <p className="mt-3 text-sm font-semibold" role="status" aria-live="polite">
        {summary} <span className="font-normal text-label-3">{voted} of {room.members.length} voted.</span>
      </p>
    </Card>
  );
}
