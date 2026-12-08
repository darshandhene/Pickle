import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import OptionCard, { OptionArt } from '../../components/OptionCard.jsx';
import { distanceLabel } from '../../lib/format.js';
import { Button, buttonClass } from '../../components/ui.jsx';
import { api } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';
import { useToast } from '../../lib/toast.jsx';
import Icon from '../../components/Icon.jsx';
import Theatres from '../../components/Theatres.jsx';

const HEADLINE = {
  majority: { lead: 'Majority', accent: 'wins.', sub: 'Most of your group said yes' },
  unanimous: { lead: 'It’s a', accent: 'match.', sub: 'It’s unanimous · everyone said yes' },
  tiebreak: { lead: 'We have a', accent: 'winner.', sub: 'Decided by a revote' },
  'top-pick': { lead: 'Decision', accent: 'made.', sub: 'Your group’s top pick' },
  pickle: { lead: 'Pickle', accent: 'picked.', sub: 'Still tied, so Pickle chose' },
};

// Why Pickle settled a stalled tie the way it did.
const WHY = {
  open: () => 'The only one open right now',
  closer: (o) => `The closest${o.distanceKm != null ? `, ${distanceLabel(o.distanceKm)} away` : ''}`,
  rating: (o) => `The better rated${o.rating ? `, ${o.rating}★` : ''}`,
  coin: () => 'Still tied, so Pickle flipped a coin',
};

// The highlight slows as it goes, like a spinner winding down, and lands on the winner.
const REVEAL_STEPS = [80, 90, 100, 115, 135, 160, 195, 240, 300, 380];
const REVEAL_HOLD = 650;

/** A short coin-flip: the highlight hops between the finalists and settles on Pickle's pick. */
function PickleReveal({ room, derived, onDone }) {
  const ids = room.winner.between;
  const winnerAt = Math.max(0, ids.indexOf(room.winner.optionId));
  const last = REVEAL_STEPS.length - 1;
  const at = (k) => (((winnerAt - (last - k)) % ids.length) + ids.length) % ids.length;
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => (step < last ? setStep(step + 1) : onDone()), step < last ? REVEAL_STEPS[step] : REVEAL_HOLD);
    return () => clearTimeout(t);
  }, [step, last, onDone]);
  const active = ids[at(step)];
  return (
    <div className="mx-auto max-w-3xl space-y-6 text-center">
      <h1 className="text-heading" role="status">
        Pickle is choosing…
      </h1>
      <div className={`grid grid-cols-2 gap-4 ${ids.length > 2 ? 'lg:grid-cols-3' : ''}`} aria-hidden="true">
        {ids.map((id) => {
          const o = derived.optionById(id);
          const on = id === active;
          return (
            <div
              key={id}
              className={`overflow-hidden rounded-3xl bg-surface text-left ring-4 transition-[transform,opacity,box-shadow] duration-150 ease-out ${
                on ? 'scale-[1.03] opacity-100 ring-pickle-500' : 'scale-[0.97] opacity-45 ring-transparent'
              }`}
            >
              <OptionArt option={o} className="h-28 w-full" />
              <p className="p-3 font-bold">{o.title}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Match(props) {
  const reduce = useReducedMotion();
  const { room } = props;
  // Play the coin-flip only right after Pickle picks, not when someone opens the result later.
  const fresh = room.winner.reason === 'pickle' && room.winner.between?.length > 1 && Date.now() - new Date(room.endedAt) < 8000;
  const [revealing, setRevealing] = useState(fresh && !reduce);
  const done = useCallback(() => setRevealing(false), []);
  return revealing ? <PickleReveal {...props} onDone={done} /> : <MatchView {...props} />;
}

function Confetti() {
  const reduce = useReducedMotion();
  const bits = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        emoji: ['🥒', '🎉', '✨', '🧡', '⭐'][i % 5],
        x: (Math.random() - 0.5) * 700,
        y: -120 - Math.random() * 320,
        r: (Math.random() - 0.5) * 360,
        d: 0.9 + Math.random() * 0.8,
      })),
    [],
  );
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-40 flex justify-center" aria-hidden="true">
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className="absolute text-2xl"
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: b.x, y: [0, b.y, b.y + 500], opacity: [1, 1, 0], rotate: b.r }}
          transition={{ duration: b.d * 2, ease: 'easeOut' }}
        >
          {b.emoji}
        </motion.span>
      ))}
    </div>
  );
}

function LinkButton({ href, children }) {
  if (typeof href !== 'string' || !/^https?:\/\//i.test(href)) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonClass({ variant: 'secondary' })}
    >
      {children}
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function MatchView({ room, me, derived, rematch, joinNextRound }) {
  const { user } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const option = derived.optionById(room.winner.optionId);
  const base = HEADLINE[room.winner.reason] || HEADLINE.unanimous;
  const { yes, of } = room.winner;
  let head = base;
  if (room.winner.reason === 'majority' && of) head = { ...base, sub: yes === of ? 'Everyone said yes' : `${yes} of ${of} said yes · the most votes` };
  // Half or fewer said yes: say who chose it, instead of calling it a majority.
  if (room.winner.reason === 'majority' && of && yes * 2 <= of && room.winner.yesBy?.length) {
    const names = room.winner.yesBy.map((p) => (p.id === me?.id ? 'you' : p.nickname));
    const list = names.length < 2 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    const solo = names.length === 1;
    head = {
      lead: solo ? (names[0] === 'you' ? 'Your' : `${names[0]}’s`) : 'Top',
      accent: 'pick.',
      sub: solo ? `Only ${list} said yes` : `${list[0].toUpperCase()}${list.slice(1)} said yes · the most votes`,
    };
  }
  if (room.winner.reason === 'pickle' && WHY[room.winner.why]) head = { ...base, sub: WHY[room.winner.why](option) };
  const isMovie = room.category === 'movies';

  // One short haptic on the reveal, in the same frame as the animation (ignored where unsupported).
  useEffect(() => {
    if (navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate([18, 40, 18]);
  }, []);

  const save = async () => {
    try {
      await api('/api/favorites', {
        method: 'POST',
        body: {
          optionId: option.id,
          category: room.category,
          title: option.title,
          subtitle: option.subtitle,
          image: option.image,
          emoji: option.emoji,
          url: option.mapsUrl || option.detailsUrl || option.trailerUrl || option.menuUrl,
        },
      });
      setSaved(true);
      toast('Saved to favorites');
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const startNewRound = async () => {
    setBusy(true);
    await rematch('fresh');
    setBusy(false);
  };

  return (
    <div className="relative mx-auto max-w-md space-y-6 text-center">
      <Confetti />
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', bounce: 0.3, duration: 0.5 }}>
        <p className="eyebrow text-label-3">{head.sub}</p>
        <h1 className="mt-3 text-6xl md:text-7xl" role="status" aria-live="assertive">
          {head.lead} <i className="text-pickle-700">{head.accent}</i>
        </h1>
      </motion.div>

      <motion.div
        initial={{ y: 40, opacity: 0, rotate: -3 }}
        animate={{ y: 0, opacity: 1, rotate: 0 }}
        transition={{ delay: 0.12, type: 'spring', bounce: 0.2, duration: 0.6 }}
        className="h-[420px] text-left"
      >
        <OptionCard option={option} category={room.category} />
      </motion.div>

      <div className="flex flex-wrap justify-center gap-2">
        {isMovie ? (
          <>
            <LinkButton href={option.showtimesUrl}>
              <Icon name="clock" />
              Find showtimes
            </LinkButton>
            <LinkButton href={option.trailerUrl}>
              <Icon name="play" filled />
              {option.trailerUrl?.startsWith('https://www.youtube.com/results?') ? 'Search trailers' : 'Watch trailer'}
            </LinkButton>
            <LinkButton href={option.detailsUrl}>
              <Icon name="info" />
              Details
            </LinkButton>
          </>
        ) : (
          <>
            <LinkButton href={option.mapsUrl}>
              <Icon name="directions" />
              Directions
            </LinkButton>
            <LinkButton href={option.menuUrl}>
              <Icon name="menu" />
              Restaurant website
            </LinkButton>
          </>
        )}
        {user && (
          <Button variant="secondary" onClick={save} disabled={saved}>
            <Icon name="heart" filled={saved} />
            {saved ? 'Saved' : 'Save to favorites'}
          </Button>
        )}
      </div>

      <Theatres room={room} />

      <div className="space-y-2 border-t border-line pt-5">
        {room.nextRoomCode ? (
          <Button className="w-full" onClick={() => joinNextRound(room.nextRoomCode)}>
            Join the next round
          </Button>
        ) : (
          derived.isHost && (
            <Button size="lg" className="w-full" onClick={startNewRound} loading={busy}>
              <Icon name="repeat" />
              New round, same group
            </Button>
          )
        )}
        {!user && (
          <p className="text-sm text-label-3">
            <Link to="/register" className="font-semibold text-pickle-700 hover:underline">
              Create an account
            </Link>{' '}
            to save favorites and host your own rooms.
          </p>
        )}
        <Link to="/" className="block pt-2 text-sm font-semibold text-label-3 hover:text-ink">
          Done
        </Link>
      </div>
    </div>
  );
}
