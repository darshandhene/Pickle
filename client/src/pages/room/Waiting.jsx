import { motion } from 'framer-motion';
import { Avatar, Button, Card } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';

export default function Waiting({ room, me, derived, act, undo }) {
  const waitingOn = room.members.filter((m) => !m.finished);
  const total = room.options.length - room.vetoed.length;
  return (
    <Card className="mx-auto max-w-md space-y-6 text-center">
      <motion.div
        initial={{ rotate: 0 }}
        animate={{ rotate: [0, -10, 8, -4, 0] }}
        transition={{ duration: 0.9, ease: 'easeOut', delay: 0.15 }}
        className="text-6xl"
        aria-hidden="true"
      >
        🥒
      </motion.div>
      <div>
        <h1 className="text-4xl">You’re all done!</h1>
        <p className="text-label-3" role="status" aria-live="polite">
          {waitingOn.length
            ? `Waiting for ${waitingOn.map((m) => m.nickname).join(', ')}…`
            : 'Tallying the votes…'}
        </p>
      </div>
      <ul className="space-y-3 text-left">
        {room.members.map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Avatar name={m.nickname} avatar={m.avatar} done={m.finished} size="sm" />
            <span className="w-24 truncate text-sm font-semibold">
              {m.nickname}
              {m.id === me.id && ' (you)'}
            </span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              <div className="h-full origin-left rounded-full bg-pickle-500 transition-transform duration-300 ease-out" style={{ transform: `scaleX(${Math.min(1, m.swipedCount / Math.max(1, total))})` }} />
            </div>
            <span className="sr-only">{m.finished ? 'finished' : `${m.swipedCount} swiped`}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-2">
        {derived.canUndo && (
          <Button variant="secondary" onClick={undo}>
            <Icon name="undo" />
            Undo my last swipe
          </Button>
        )}
        {derived.isHost && waitingOn.length > 0 && (
          <Button variant="ghost" onClick={() => act('/end')}>
            Don’t wait, show results now
          </Button>
        )}
      </div>
    </Card>
  );
}
