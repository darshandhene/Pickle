import { useState } from 'react';
import { motion } from 'framer-motion';
import { OptionArt, OptionFacts } from '../../components/OptionCard.jsx';
import { Button, Card } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';

export default function Results({ room, derived, act }) {
  const [busy, setBusy] = useState('');
  const picks = room.topPicks;
  const run = async (key, path, body) => {
    setBusy(key);
    await act(path, body);
    setBusy('');
  };
  const host = room.members.find((m) => m.isHost);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="text-center">
        <h1 className="text-5xl">No perfect match, but close!</h1>
        <p className="text-label-3">Here are your group’s Top Picks. Super Likes count double.</p>
      </div>

      <ol className="space-y-3">
        {picks.map((p, i) => {
          const o = derived.optionById(p.optionId);
          return (
            <motion.li
              key={p.optionId}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: [0, 0.05, 0.09, 0.12, 0.14][i] ?? 0.14, duration: 0.3, ease: [0.23, 1, 0.32, 1] }}
              className="flex items-center gap-4 rounded-3xl bg-surface p-3 pr-5 shadow-sm ring-1 ring-line"
            >
              <span className="w-6 text-center text-lg font-bold text-pickle-700">{i + 1}</span>
              <OptionArt option={o} className="h-16 w-16 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="truncate font-bold">{o.title}</p>
                <OptionFacts option={o} category={room.category} />
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                    <div className="h-full rounded-full bg-pickle-500" style={{ width: `${p.approval}%` }} />
                  </div>
                  <span className="text-xs font-semibold text-label-3">
                    {p.approval}% yes{p.supers ? ` · ${p.supers}★` : ''}
                  </span>
                </div>
              </div>
              {derived.isHost && (
                <Button
                  size="sm"
                  variant={i === 0 ? 'primary' : 'secondary'}
                  onClick={() => run(p.optionId, '/finalize', { optionId: p.optionId })}
                  loading={busy === p.optionId}
                  aria-label={`Choose ${o.title}`}
                >
                  Choose
                </Button>
              )}
            </motion.li>
          );
        })}
      </ol>

      {derived.isHost ? (
        picks.length >= 2 && (
          <Card className="flex flex-col items-center gap-3 text-center">
            <p className="font-semibold">Still can’t decide?</p>
            <Button size="lg" onClick={() => run('tb', '/tiebreak')} loading={busy === 'tb'}>
              <Icon name="timer" />
              30-second tie-breaker
            </Button>
            <p className="text-xs text-label-3">Everyone votes once between the top 3. Most votes wins.</p>
          </Card>
        )
      ) : (
        <p className="rounded-2xl bg-pickle-50 py-4 text-center font-semibold text-pickle-800" role="status">
          {host?.nickname || 'The host'} is choosing the winner or starting a tie-breaker…
        </p>
      )}
    </div>
  );
}
