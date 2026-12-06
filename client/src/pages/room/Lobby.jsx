import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { AnimatePresence, motion } from 'framer-motion';
import { Avatar, Button, Card } from '../../components/ui.jsx';
import { CATEGORY } from '../../lib/constants.js';
import { joinUrl } from '../../lib/format.js';
import { useToast } from '../../lib/toast.jsx';
import Icon from '../../components/Icon.jsx';
import Theatres from '../../components/Theatres.jsx';
import LobbyFilters from './LobbyFilters.jsx';
import LobbyPick from './LobbyPick.jsx';

const LOBBY_PHOTO = {
  restaurants: 'https://images.unsplash.com/photo-1516211697506-8360dbcfe9a4?auto=format&fit=crop&w=1400&q=80',
  movies: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1400&q=80',
};

export default function Lobby({ room, me, derived, act }) {
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const [changingReady, setChangingReady] = useState(false);
  const [editing, setEditing] = useState(room.needsFilterEdit && derived.isHost);
  const isReady = room.members.find((member) => member.id === me.id)?.ready ?? false;
  const hasVoted = me.pick != null; // '' (Anything) counts as a vote
  const voteWord = room.category === 'restaurants' ? 'cuisine' : 'genre';
  const canStart = !room.needsFilterEdit && room.members.length >= 2 && room.members.length <= 8 && room.members.every((member) => member.ready);
  let startHint = 'Everyone must be ready to start.';
  if (room.needsFilterEdit) startHint = 'Save the new filters before starting.';
  else if (room.members.length < 2) startHint = 'Invite at least one friend to start.';
  else if (room.members.length > 8) startHint = 'Only eight people can play at once.';
  const url = joinUrl(room.code);
  const cat = CATEGORY[room.category];

  const share = async () => {
    const text = `Help us pick! Join my Pickle room ${room.code}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Pickle', text, url });
        return;
      } catch {
        // cancelled: fall back to copy
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast('Invite link copied');
    } catch {
      toast(`Share this link: ${url}`);
    }
  };

  const start = async () => {
    setStarting(true);
    await act('/start');
    setStarting(false);
  };

  const toggleReady = async () => {
    setChangingReady(true);
    await act('/ready', { ready: !isReady });
    setChangingReady(false);
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1.1fr]">
      {/* Hero panel: photo backdrop, the room code set large in the serif. */}
      <section
        className="photo-panel relative flex min-h-[34rem] flex-col justify-between overflow-hidden rounded-[2rem] p-6 text-white ring-1 ring-line sm:p-8"
        style={{ '--bg': `url('${LOBBY_PHOTO[room.category] || LOBBY_PHOTO.restaurants}')` }}
      >
        <div className="relative z-[2]">
          <p className="eyebrow opacity-80">
            Your room is ready · {room.category === 'movies' ? (room.filters?.mode === 'out' ? 'In theatres' : 'Streaming') : cat.label} · {room.options.length} options
          </p>
          <h1 className="mt-3 text-4xl">Invite your group</h1>
          <p
            className="mt-2 font-serif text-[clamp(4rem,9vw,7rem)] leading-[0.85] tracking-[0.02em] text-pickle-700"
            aria-label={`Room code ${room.code.split('').join(' ')}`}
          >
            {room.code}
          </p>
        </div>
        <div className="relative z-[2] flex flex-wrap items-end justify-between gap-5">
          <div className="space-y-3">
            <Button variant="secondary" onClick={share}>
              <Icon name="share" />
              Share invite link
            </Button>
            <p className="max-w-[16rem] text-xs break-all opacity-70">{url}</p>
          </div>
          <div className="rounded-2xl bg-paper p-2.5">
            <QRCodeSVG value={url} size={132} fgColor="#14110f" bgColor="#f4eee6" aria-label="QR code to join this room" role="img" />
          </div>
        </div>
      </section>

      <Card className={`flex flex-col ${derived.isHost ? '' : 'order-first md:order-none'}`}>
        <h2 className="text-3xl">
          Who’s here <span className="text-label-3">({room.members.length})</span>
        </h2>
        <ul className="mt-4 flex-1 space-y-2" aria-live="polite">
          <AnimatePresence initial={false}>
            {room.members.map((m) => (
              <motion.li
                key={m.id}
                layout
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
                className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2"
              >
                <Avatar name={m.nickname} avatar={m.avatar} />
                <span className="font-semibold">
                  {m.nickname}
                  {m.id === me.id && <span className="font-normal text-label-3"> (you)</span>}
                </span>
                <span className={`ml-auto whitespace-nowrap text-xs font-semibold ${m.ready ? 'text-pickle-700' : 'text-label-3'}`}>
                  {m.ready ? 'Ready' : 'Not ready'}
                </span>
                {m.isHost && <span className="rounded-full bg-pickle-100 px-2.5 py-0.5 text-xs font-bold text-pickle-800">Host</span>}
                {m.isGuest && !m.isHost && <span className="text-xs text-label-3">Guest</span>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className="mt-6 space-y-2">
          <Button variant="secondary" className="w-full" aria-pressed={isReady} onClick={toggleReady} loading={changingReady} disabled={editing || (!isReady && !hasVoted)}>
            {isReady ? 'Mark not ready' : 'Mark ready'}
          </Button>
          {!hasVoted && (
            <p className="text-center text-xs font-semibold text-label-2">Vote for a {voteWord} first, then you can mark ready.</p>
          )}
          {derived.isHost ? (
            <>
              <Button size="lg" className="w-full" onClick={start} loading={starting} disabled={!canStart || editing || changingReady}>
                Start swiping
              </Button>
              {!canStart && <p className="text-center text-xs text-label-3">{startHint}</p>}
              {!editing && <Button variant="ghost" className="w-full" onClick={() => setEditing(true)}>Edit filters</Button>}
            </>
          ) : (
            <p className="flex items-center justify-center gap-2 rounded-2xl bg-pickle-50 py-4 font-semibold text-pickle-800" role="status">
              <span className="h-2 w-2 animate-pulse rounded-full bg-pickle-500" aria-hidden="true" />
              Waiting for {room.members.find((m) => m.isHost)?.nickname || 'the host'} to start…
            </p>
          )}
        </div>
      </Card>
      <LobbyPick room={room} me={me} act={act} />
      {derived.isHost && editing && <LobbyFilters room={room} act={act} onClose={() => setEditing(false)} />}
      <Theatres room={room} className="md:col-span-2" />
    </div>
  );
}
