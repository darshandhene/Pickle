import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Card, ErrorBox, PageSpinner, buttonClass } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import DiscoveryCredits from '../../components/DiscoveryCredits.jsx';
import { CATEGORY } from '../../lib/constants.js';
import ConfirmDialog from '../../components/ConfirmDialog.jsx';
import { useRoom } from './useRoom.js';
import Lobby from './Lobby.jsx';
import Swiping from './Swiping.jsx';
import Waiting from './Waiting.jsx';
import SecondLook from './SecondLook.jsx';
import Results from './Results.jsx';
import Tiebreak from './Tiebreak.jsx';
import Match from './Match.jsx';

const listNames = (names) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names);

export default function RoomPage() {
  const code = useParams().code.toUpperCase();
  return <RoomView key={code} code={code} />;
}

function RoomView({ code }) {
  const r = useRoom(code);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const status = r.room?.status;

  // New stage (lobby → swiping → match…): start at the top of the page.
  useEffect(() => {
    if (status) window.scrollTo({ top: 0 });
  }, [status, code]);

  if (r.error && !r.room) {
    return (
      <div className="mx-auto max-w-md space-y-4 pt-10 text-center">
        <ErrorBox>{r.error}</ErrorBox>
        <Link to="/" className="font-semibold text-pickle-700 hover:underline">
          Back home
        </Link>
      </div>
    );
  }
  if (!r.room || !r.derived) return <PageSpinner label="Loading room" />;

  const { room } = r;
  const props = { ...r, code };
  const canLeave = ['lobby', 'swiping', 'tiebreak'].includes(room.status);

  let view;
  const lookingAgain = room.status === 'swiping' && Boolean(r.me && room.secondLook?.memberIds.includes(r.me.id));
  if (room.status === 'lobby') view = <Lobby {...props} />;
  else if (lookingAgain) view = <SecondLook {...props} />;
  else if (room.status === 'swiping') view = r.derived.remaining.length ? <Swiping {...props} /> : <Waiting {...props} />;
  else if (room.status === 'results') view = <Results {...props} />;
  else if (room.status === 'tiebreak') view = <Tiebreak {...props} />;
  else if (room.status === 'matched') view = <Match {...props} />;
  else
    view = (
      <Card className="mx-auto max-w-md space-y-3 text-center">
        <p className="text-4xl" aria-hidden="true">
          🚪
        </p>
        <h1 className="text-heading">This room is closed</h1>
        <Link to="/" className="font-semibold text-pickle-700 hover:underline">
          Back home
        </Link>
      </Card>
    );

  return (
    <div className="space-y-4">
      {/* Apple-style bar: way out on the left, where you are in the middle, status on the right. */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="justify-self-start">
          {canLeave ? (
            <Button variant="ghost" size="sm" className="-ml-2 pl-2" onClick={() => setConfirmLeave(true)}>
              <Icon name="back" strokeWidth={2.2} />
              Leave
            </Button>
          ) : (
            <Link to="/" className={buttonClass({ variant: 'ghost', size: 'sm', className: '-ml-2 pl-2' })}>
              <Icon name="back" strokeWidth={2.2} />
              Home
            </Link>
          )}
        </div>
        <p className="text-center text-sm font-semibold">
          {CATEGORY[room.category]?.label ?? 'Room'} <span className="text-label-3">·</span>{' '}
          <span className="font-mono tracking-wider">{room.code}</span>
        </p>
        <div className="justify-self-end">
          {!r.connected && (
            <span role="status" className="rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200">
              Reconnecting…
            </span>
          )}
        </div>
      </div>
      {room.groupPick && room.status === 'swiping' && (
        <p className="rounded-xl bg-pickle-50 px-4 py-2 text-center text-sm font-semibold text-pickle-800" role="status">
          {room.groupPick.choices.length === 1
            ? `The group picked ${room.groupPick.choices[0] || 'Anything'} (${room.groupPick.votes} of ${room.groupPick.voted} votes).`
            : `Everyone’s picks are in: you’re swiping a mix of ${listNames(room.groupPick.choices.map((c) => c || 'Anything'))}.`}
        </p>
      )}
      {room.notice && room.status === 'lobby' && (
        <p className="rounded-xl bg-amber-400/10 px-4 py-2 text-sm text-amber-200 ring-1 ring-amber-400/25">{room.notice}</p>
      )}
      {r.needsSwipeRetry && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-400/10 p-3 text-sm text-ink">
          <p role="status">We couldn’t confirm your swipe. Try again when you’re connected.</p>
          <Button size="sm" variant="secondary" onClick={r.retrySwipes}>Retry swipe</Button>
        </div>
      )}
      {/* Each stage of the room (lobby, swiping, results…) settles in, instead of snapping. */}
      <div key={lookingAgain ? 'second-look' : room.status === 'swiping' && !r.derived.remaining.length ? 'waiting' : room.status} className="view-enter">
        {view}
      </div>
      <DiscoveryCredits source={room.source} theatres={Boolean(room.theatres.length)} />
      <ConfirmDialog
        open={confirmLeave}
        title="Leave this room?"
        confirmLabel="Leave"
        onCancel={() => setConfirmLeave(false)}
        onConfirm={() => {
          setConfirmLeave(false);
          r.leave();
        }}
      >
        Your swipes won’t count toward the match anymore.
        {r.derived.isHost && room.members.length > 1 ? ' Someone else will become the host.' : ''}
      </ConfirmDialog>
    </div>
  );
}
