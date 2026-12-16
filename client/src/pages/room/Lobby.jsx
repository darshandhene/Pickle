import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Avatar } from '../../components/ui.jsx';
import { GENRES } from '../../lib/constants.js';
import { joinUrl } from '../../lib/format.js';
import { useToast } from '../../lib/toast.jsx';
import { copyText, prefersShareSheet } from '../../lib/clipboard.js';
import Theatres from '../../components/Theatres.jsx';
import LobbyFilters from './LobbyFilters.jsx';
import './lobby-design.css';

/*
 * The lobby, built to the team's PickleLobby.html design: an invite strip, then the
 * cuisine (or genre) vote at two-thirds width and "Who's here" at one-third.
 */

// Restaurants: [vote value, label, x, y] — x/y is the dish's centre in lobby-art.jpg.
const CUISINE_TILES = [
  ['', 'Anything', 132, 503], ['American', 'American', 372, 503], ['Burgers', 'Burgers', 647, 503], ['Cafe', 'Café', 895, 502],
  ['Chinese', 'Chinese', 130, 612], ['Indian', 'Indian', 374, 611], ['Italian', 'Italian', 646, 610], ['Japanese', 'Japanese', 893, 609],
  ['Korean', 'Korean', 130, 720], ['Mediterranean', 'Mediterranean', 374, 720], ['Mexican', 'Mexican', 646, 722], ['Middle Eastern', 'Middle Eastern', 896, 723],
  ['Pizza', 'Pizza', 129, 832], ['Thai', 'Thai', 373, 831], ['Vegan', 'Vegan', 647, 831], ['Vietnamese', 'Vietnamese', 894, 831],
];
const ROSTER_PREVIEW_SIZE = 6;
// Movies: the design has no genre artwork, so genres use the 3D pictures in public/emoji.
const GENRE_TILES = [['', 'Anything'], ...GENRES.map((g) => [g, g === 'Science Fiction' ? 'Sci-fi' : g])];
const slug = (v) => (v === '' ? 'anything' : v.toLowerCase().replace(/\s+/g, '-'));

function Art({ x, y }) {
  return <span aria-hidden="true" className="pk-art pk-food" style={{ '--x': x, '--y': y }} />;
}

function Glyph({ name }) {
  const paths = {
    copy: (
      <>
        <rect x="8" y="3" width="13" height="14" rx="3" />
        <path d="M15 20v1H6a3 3 0 0 1-3-3V9h2" />
      </>
    ),
    share: <path d="M12 15V2m-5 5 5-5 5 5M6 10H3v11h18V10h-3" />,
    filters: (
      <>
        <path d="M2 5h4m4 0h12M2 12h12m4 0h4M2 19h6m4 0h10" />
        <circle cx="8" cy="5" r="2" />
        <circle cx="16" cy="12" r="2" />
        <circle cx="10" cy="19" r="2" />
      </>
    ),
    check: <path d="m5 12 5 5L20 7" />,
  };
  return (
    <svg aria-hidden="true" width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  );
}

export default function Lobby({ room, me, derived, act }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [rosterExpanded, setRosterExpanded] = useState(false);
  const [voting, setVoting] = useState(null);
  const [editing, setEditing] = useState(room.needsFilterEdit && derived.isHost);

  const restaurants = room.category === 'restaurants';
  const people = room.members;
  const visiblePeople = rosterExpanded ? people : people.slice(0, ROSTER_PREVIEW_SIZE);
  const hiddenCount = Math.max(0, people.length - ROSTER_PREVIEW_SIZE);
  const self = people.find((m) => m.id === me.id);
  const isReady = self?.ready ?? false;
  const myVote = voting ?? me.pick; // null = not voted, '' = Anything
  const hasVoted = myVote != null;
  const readyCount = people.filter((m) => m.ready).length;
  const votedCount = room.picks?.voted ?? 0;
  const canStart = !room.needsFilterEdit && people.length >= 2 && readyCount === people.length;
  const showStart = derived.isHost && canStart;
  const url = joinUrl(room.code);
  const tiles = restaurants ? CUISINE_TILES : GENRE_TILES;
  const labelOf = (v) => tiles.find(([value]) => value === v)?.[1] ?? v;
  const noun = restaurants ? 'cuisine' : 'genre';
  const kicker = restaurants ? 'Restaurants' : room.filters?.mode === 'out' ? 'In theatres' : 'Streaming';

  const run = async (fn) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };
  const vote = async (value) => {
    if (voting !== null || value === myVote) return;
    setVoting(value);
    await act('/pick', { pick: value });
    setVoting(null);
  };
  const setReady = (ready) => run(() => act('/ready', { ready }));
  const start = () => run(() => act('/start'));

  const copy = async (text, done) => {
    toast((await copyText(text)) ? done : `Couldn’t copy automatically. The link is ${text}`);
  };
  const share = async () => {
    // Phones open the share sheet. Laptops copy at once, while the click still allows it.
    if (prefersShareSheet()) {
      try {
        await navigator.share({ title: 'Join my Pickle room', text: `Help us pick! Join my Pickle room ${room.code}`, url });
        return;
      } catch (error) {
        if (error?.name === 'AbortError') return;
      }
    }
    await copy(url, 'Invite link copied');
  };

  let status;
  if (!hasVoted) status = `Vote for a ${noun} to get ready.`;
  else if (showStart) status = 'Everyone is ready.';
  else if (isReady) status = derived.isHost ? 'Waiting for everyone to get ready.' : 'Waiting for the host to start.';
  else status = 'You can start swiping once everyone is ready.';
  let notice = null;
  if (derived.isHost && room.needsFilterEdit) notice = 'Save the new filters before starting.';
  else if (derived.isHost && people.length < 2) notice = 'Invite at least one friend to start.';

  return (
    <div className="pk-lobby">
      <section className={`pk-invite ${restaurants ? '' : 'pk-invite--movies'}`} aria-label="Invite your group">
        <div>
          <div className="pk-kicker">
            {kicker} · {room.options.length} options
          </div>
          <div className="pk-line">
            Invite your group
            <button type="button" className="pk-code" aria-label={`Copy room code ${room.code}`} onClick={() => copy(room.code, 'Room code copied')}>
              {room.code}
              <Glyph name="copy" />
            </button>
          </div>
        </div>
        <button type="button" className="pk-outline" onClick={share}>
          <Glyph name="share" />
          Share link
        </button>
        <QRCodeSVG className="pk-qr" title="Scan to join the room" value={url} marginSize={4} bgColor="#fffaf1" fgColor="#160f09" />
      </section>

      <div className="pk-columns">
        <section className="pk-vote">
          <div className="pk-between">
            <h1 id="pk-question">{restaurants ? 'What’s everyone craving?' : 'What’s everyone in the mood for?'}</h1>
            <span aria-live="polite">
              {votedCount} of {people.length} voted
            </span>
          </div>
          <p>{isReady ? 'Undo ready to change your vote.' : `Pick one. The top choice decides which ${restaurants ? 'restaurants' : 'movies'} you’ll swipe.`}</p>
          <div className="pk-grid" role="group" aria-labelledby="pk-question">
            {tiles.map(([value, label, x, y]) => (
              <button
                key={value || 'anything'}
                type="button"
                className="pk-tile"
                aria-pressed={value === myVote}
                disabled={isReady || busy || voting !== null}
                onClick={() => vote(value)}
              >
                {restaurants ? <Art x={x} y={y} /> : <img className="pk-pic" src={`/emoji/${slug(value)}.png`} alt="" />}
                <span>{label}</span>
                {value === myVote && (
                  <i>
                    <Glyph name="check" />
                  </i>
                )}
              </button>
            ))}
          </div>
        </section>

        <aside className="pk-panel">
          <div className="pk-between">
            <h2>Who’s here ({people.length})</h2>
            <small aria-live="polite">
              {readyCount} of {people.length} ready
            </small>
          </div>
          <ul id="lobby-roster" className={rosterExpanded ? 'max-h-72 overflow-y-auto' : undefined}>
            {visiblePeople.map((m) => (
              <li key={m.id}>
                <span className="pk-avatar-wrap">
                  <Avatar name={m.nickname} avatar={m.avatar} />
                </span>
                <span>
                  {m.nickname}
                  {m.id === me.id ? ' (you)' : ''}
                </span>
                {m.isHost && <b>Host</b>}
                <small className={m.ready ? 'pk-gold' : ''}>{m.ready ? '✓ Ready' : 'Not ready'}</small>
              </li>
            ))}
          </ul>
          {hiddenCount > 0 && (
            <button
              type="button"
              className="pk-undo"
              aria-expanded={rosterExpanded}
              aria-controls="lobby-roster"
              onClick={() => setRosterExpanded((expanded) => !expanded)}
            >
              {rosterExpanded ? 'Show fewer players' : `Show ${hiddenCount} more ${hiddenCount === 1 ? 'player' : 'players'}`}
            </button>
          )}
          <div className="pk-between pk-choice">
            <span>Your vote</span>
            <strong key={hasVoted ? `v-${myVote}` : 'none'}>{hasVoted ? labelOf(myVote) : `Choose a ${noun}`}</strong>
          </div>
          <button
            type="button"
            className="pk-action"
            disabled={!hasVoted || busy || editing}
            onClick={() => (showStart ? start() : setReady(!isReady))}
          >
            {showStart ? 'Start swiping →' : isReady ? 'Undo ready' : 'I’m ready'}
          </button>
          <p role="status">{status}</p>
          {notice && <p className="pk-notice">{notice}</p>}
          {showStart && (
            <button type="button" className="pk-undo" onClick={() => setReady(false)} disabled={busy}>
              Undo ready
            </button>
          )}
          {derived.isHost && !editing && (
            <button type="button" className="pk-edit" onClick={() => setEditing(true)}>
              <Glyph name="filters" />
              Edit filters
            </button>
          )}
        </aside>
      </div>

      {derived.isHost && editing && (
        <div className="mt-6">
          <LobbyFilters room={room} act={act} onClose={() => setEditing(false)} />
        </div>
      )}
      <Theatres room={room} className="mt-6" />
    </div>
  );
}
