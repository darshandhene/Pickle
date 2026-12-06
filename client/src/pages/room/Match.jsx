import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import OptionCard from '../../components/OptionCard.jsx';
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
};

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

export default function Match({ room, derived, rematch, joinNextRound }) {
  const { user } = useAuth();
  const toast = useToast();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const option = derived.optionById(room.winner.optionId);
  const base = HEADLINE[room.winner.reason] || HEADLINE.unanimous;
  const { yes, of } = room.winner;
  const head =
    room.winner.reason === 'majority' && of
      ? { ...base, sub: yes === of ? 'Everyone said yes' : `${yes} of ${of} said yes · the most votes` }
      : base;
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
