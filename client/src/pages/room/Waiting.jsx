import { motion } from 'framer-motion';
import { Button, Card } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { GroupProgress } from './Swiping.jsx';

export default function Waiting({ room, derived, act, undo }) {
  const { finished, total } = room.progress;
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
        <h1 className="text-heading">You’re all done!</h1>
        <p className="mt-1 text-label-3">The winner is revealed once everyone has swiped every card. Most votes wins.</p>
      </div>
      <GroupProgress room={room} />
      <div className="flex flex-col gap-2">
        {derived.canUndo && (
          <Button variant="secondary" onClick={undo}>
            <Icon name="undo" />
            Undo my last swipe
          </Button>
        )}
        {derived.isHost && finished < total && (
          <Button variant="ghost" onClick={() => act('/end')}>
            Don’t wait, show results now
          </Button>
        )}
      </div>
    </Card>
  );
}
