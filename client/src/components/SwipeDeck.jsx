import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import OptionCard from './OptionCard.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import DetailsDialog from './DetailsDialog.jsx';
import Icon from './Icon.jsx';

// Where the deck goes when a card leaves, and how.
// Pointer-driven exits are springs that inherit the finger's velocity (no seam
// between drag and animation). Keyboard exits don't animate at all: they're
// repeated many times a session and motion would only slow them down.
const OFFSCREEN = 700;
const exitFor = (value, { source = 'pointer', velocity = 0 } = {}) => {
  if (source === 'keyboard') return { opacity: 0, transition: { duration: 0 } };
  // Drag: the card is already flying under its own spring; the exit only fades it.
  if (source === 'drag') return { opacity: 0, transition: { opacity: { duration: 0.2, delay: 0.12 } } };
  const flick = { type: 'spring', bounce: 0, duration: 0.45 };
  switch (value) {
    case 'like':
      return { x: OFFSCREEN, opacity: 0, transition: { x: { ...flick, velocity: Math.max(velocity, 1200) }, opacity: { duration: 0.2, delay: 0.15 } } };
    case 'dislike':
      return { x: -OFFSCREEN, opacity: 0, transition: { x: { ...flick, velocity: Math.min(velocity, -1200) }, opacity: { duration: 0.2, delay: 0.15 } } };
    case 'super':
      return { y: -OFFSCREEN, opacity: 0, transition: { y: { ...flick, velocity: -1400 }, opacity: { duration: 0.2, delay: 0.15 } } };
    default: // veto: sinks away
      return { y: 160, scale: 0.9, opacity: 0, transition: { duration: 0.25, ease: [0.23, 1, 0.32, 1] } };
  }
};

const variants = { exit: (c) => c };

// Apple's momentum projection: where would this flick come to rest?
const project = (velocity, rate = 0.998) => ((velocity / 1000) * rate) / (1 - rate);
const COMMIT_DISTANCE = 140;
const MIN_TRAVEL = 40;

const haptic = (pattern) => {
  if (typeof navigator !== 'undefined' && navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigator.vibrate(pattern);
  }
};

function DeckCard({ option, category, isTop, instant, onDecide }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-14, 14]);
  const yesOpacity = useTransform(x, [24, 110], [0, 1]);
  const noOpacity = useTransform(x, [-110, -24], [1, 0]);

  return (
    <motion.div
      className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      style={isTop ? { x, rotate, zIndex: 2 } : { zIndex: 1 }}
      initial={false}
      animate={isTop ? { scale: 1, y: 0 } : { scale: 0.95, y: 12 }}
      transition={instant ? { duration: 0 } : { type: 'spring', bounce: 0, duration: 0.35 }}
      exit="exit"
      variants={variants}
      drag={isTop ? 'x' : false}
      dragMomentum={false}
      onDragEnd={(_, info) => {
        const v = info.velocity.x;
        const dx = info.offset.x;
        const landing = dx + project(v);
        // A flick counts if it's heading the way the card already moved, and moved enough to be intentional.
        const intentional = Math.abs(dx) >= MIN_TRAVEL && Math.sign(landing) === Math.sign(dx);
        const dir = intentional && landing > COMMIT_DISTANCE ? 1 : intentional && landing < -COMMIT_DISTANCE ? -1 : 0;
        // Framer runs its own end-of-drag animation right after this callback; start ours a frame later so it wins.
        requestAnimationFrame(() => {
          if (dir) {
            // Committed: keep flying the way the finger threw it, at the finger's speed.
            animate(x, dir * OFFSCREEN, { type: 'spring', bounce: 0, duration: 0.45, velocity: dir > 0 ? Math.max(v, 900) : Math.min(v, -900) });
          } else {
            // Not committed: settle home, carrying the release velocity so there's no jolt.
            animate(x, 0, { type: 'spring', bounce: 0, duration: 0.35, velocity: v });
          }
        });
        if (dir) onDecide(dir > 0 ? 'like' : 'dislike');
      }}
      aria-hidden={!isTop}
    >
      <OptionCard option={option} category={category} />
      {isTop && (
        <>
          <motion.span
            style={{ opacity: yesOpacity }}
            className="pointer-events-none absolute top-6 left-6 -rotate-12 rounded-xl border-4 border-pickle-500 bg-canvas/60 px-3 py-1 text-3xl font-bold tracking-tight text-pickle-500"
            aria-hidden="true"
          >
            YES
          </motion.span>
          <motion.span
            style={{ opacity: noOpacity }}
            className="pointer-events-none absolute top-6 right-6 rotate-12 rounded-xl border-4 border-red-500 bg-canvas/60 px-3 py-1 text-3xl font-bold tracking-tight text-red-400"
            aria-hidden="true"
          >
            NOPE
          </motion.span>
        </>
      )}
    </motion.div>
  );
}

function RoundButton({ label, onClick, disabled, className = '', size = 'md', children, kbd }) {
  const sz =
    size === 'lg'
      ? 'h-14 w-14 text-2xl sm:h-16 sm:w-16 sm:text-3xl'
      : size === 'sm'
        ? 'h-10 w-10 text-base sm:h-11 sm:w-11 sm:text-lg'
        : 'h-12 w-12 text-xl sm:h-13 sm:w-13 sm:text-2xl';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={kbd ? `${label} (${kbd})` : label}
      title={kbd ? `${label} · ${kbd}` : label}
      className={`flex ${sz} items-center justify-center rounded-full transition-[transform,opacity,background-color,color] duration-150 ease-out active:scale-95 disabled:opacity-30 ${className || 'bg-white/6 ring-1 ring-white/30 backdrop-blur-md hover:bg-white/14'}`}
    >
      {children}
    </button>
  );
}

export default function SwipeDeck({ cards, total, category, onSwipe, onUndo, canUndo, superUsed, vetoUsed }) {
  const [exit, setExit] = useState(() => exitFor('like'));
  const [instant, setInstant] = useState(false);
  const [confirmVeto, setConfirmVeto] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const top = cards[0];
  const position = total - cards.length + 1;

  const commit = useCallback(
    (value, how = {}) => {
      if (!top) return;
      setInstant(how.source === 'keyboard');
      setExit(exitFor(value, how));
      if (how.source === 'drag') haptic(8);
      onSwipe(top, value);
    },
    [top, onSwipe],
  );

  const decide = useCallback(
    (value, how = {}) => {
      if (!top) return;
      if (value === 'super' && superUsed) return;
      if (value === 'veto') {
        if (!vetoUsed) setConfirmVeto(true);
        return;
      }
      commit(value, how);
    },
    [top, superUsed, vetoUsed, commit],
  );

  useEffect(() => {
    const onKey = (e) => {
      if (confirmVeto || showDetails || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
      const map = { ArrowRight: 'like', ArrowLeft: 'dislike', ArrowUp: 'super', ArrowDown: 'veto' };
      if (map[e.key]) {
        e.preventDefault();
        decide(map[e.key], { source: 'keyboard' });
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        setShowDetails(true);
      } else if ((e.key === 'Backspace' || e.key === 'z') && canUndo) {
        e.preventDefault();
        onUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decide, onUndo, canUndo, confirmVeto, showDetails]);

  return (
    <div className="flex flex-col items-center gap-5">
      <p className="sr-only" aria-live="polite">
        {top ? `Card ${position} of ${total}: ${top.title}. ${top.subtitle}.` : ''}
      </p>
      <div className="relative h-[min(58vh,500px)] min-h-[380px] w-full max-w-sm">
        <AnimatePresence custom={exit} initial={false}>
          {cards
            .slice(0, 2)
            .reverse()
            .map((o) => (
              <DeckCard
                key={o.id}
                option={o}
                category={category}
                isTop={o.id === top.id}
                instant={instant}
                onDecide={(value, how) => decide(value, { ...how, source: 'drag' })}
              />
            ))}
        </AnimatePresence>
        {/* Sits above the card, outside the draggable layer, so pressing it never starts a drag. */}
        {top && (
          <button
            type="button"
            onClick={() => setShowDetails(true)}
            aria-label={`Details for ${top.title} (I)`}
            title="Details · I"
            className="absolute top-4 right-4 z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-canvas/55 px-4 text-sm font-medium text-white ring-1 ring-white/30 backdrop-blur-md transition-[transform,background-color] duration-150 ease-out hover:bg-canvas/75 active:scale-95"
          >
            <Icon name="info" />
            Details
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 sm:gap-4">
        <RoundButton label="Undo last swipe" kbd="Z" size="sm" onClick={onUndo} disabled={!canUndo} className="bg-white/6 text-label-2 ring-1 ring-white/30 backdrop-blur-md hover:bg-white/14">
          <Icon name="undo" />
        </RoundButton>
        <RoundButton label="No" kbd="←" size="lg" onClick={() => decide('dislike')} className="bg-white/6 text-ink ring-1 ring-white/30 backdrop-blur-md hover:bg-paper hover:text-canvas">
          <Icon name="close" strokeWidth={2.6} />
        </RoundButton>
        <RoundButton
          label={superUsed ? 'Super Like used' : 'Super Like (counts double)'}
          kbd="↑"
          onClick={() => decide('super')}
          disabled={superUsed}
          className="bg-pickle-500 text-canvas hover:bg-pickle-700"
        >
          <Icon name="star" filled />
        </RoundButton>
        <RoundButton label="Yes" kbd="→" size="lg" onClick={() => decide('like')} className="bg-white/6 text-pickle-500 ring-1 ring-white/30 backdrop-blur-md hover:bg-paper">
          <Icon name="heart" filled />
        </RoundButton>
        <RoundButton
          label={vetoUsed ? 'Veto used' : 'Veto (removes it for everyone)'}
          kbd="↓"
          size="sm"
          onClick={() => decide('veto')}
          disabled={vetoUsed}
          className="bg-white/6 text-red-300 ring-1 ring-white/30 backdrop-blur-md hover:bg-white/14"
        >
          <Icon name="veto" strokeWidth={2.2} />
        </RoundButton>
      </div>
      <p className="hidden text-xs text-label-3 sm:block">
        Keyboard: ← no · → yes · ↑ Super Like · ↓ Veto · I details · Z undo
      </p>

      <ConfirmDialog
        open={confirmVeto}
        eyebrow="Use your one veto?"
        title={
          <>
            A hard no <i>for everyone?</i>
          </>
        }
        confirmLabel="Yes, veto"
        cancelLabel="Keep it"
        onCancel={() => setConfirmVeto(false)}
        onConfirm={() => {
          setConfirmVeto(false);
          commit('veto');
        }}
      >
        This removes {top?.title ?? 'it'} for everyone in the room. You only get one Veto, so save it for a hard no like an
        allergy. Nobody will see that it was you, and Undo gives your Veto back.
      </ConfirmDialog>
      <DetailsDialog
        option={showDetails ? top : null}
        category={category}
        onClose={() => setShowDetails(false)}
        onVote={(value) => {
          setShowDetails(false);
          commit(value);
        }}
      />
    </div>
  );
}
