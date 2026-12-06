import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, Card, ErrorBox, Field, Input, PageSpinner } from '../components/ui.jsx';
import AvatarFace, { randomAvatar } from '../components/AvatarFace.jsx';
import AvatarMaker from '../components/AvatarMaker.jsx';
import Icon from '../components/Icon.jsx';
import { api, store } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { CATEGORY } from '../lib/constants.js';

export default function Join() {
  const { code: rawCode } = useParams();
  const code = rawCode?.toUpperCase();
  const navigate = useNavigate();
  const { user, ready } = useAuth();
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(Boolean(code));
  const [codeInput, setCodeInput] = useState('');
  const [nickname, setNickname] = useState(store.nickname());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Guests pick a face here; signed-in people use the one on their profile.
  const [avatar, setAvatar] = useState(() => store.guestAvatar() || randomAvatar());
  const [customizing, setCustomizing] = useState(false);

  useEffect(() => {
    if (user && !store.nickname()) setNickname(user.name);
  }, [user]);

  useEffect(() => {
    if (!code || !ready) return;
    setLoading(true);
    setError('');
    api(`/api/rooms/${code}`, { room: code })
      .then(({ room: r, me }) => {
        if (me) navigate(`/room/${code}`, { replace: true });
        else setRoom(r);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [code, ready, navigate]);

  if (!code) {
    return (
      <div className="mx-auto max-w-md pt-6">
        <Card className="space-y-4 p-8">
          <h1 className="text-title">Join a room</h1>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (codeInput.trim()) navigate(`/join/${codeInput.trim().toUpperCase()}`);
            }}
          >
            <Field label="Room code" id="code">
              <Input
                id="code"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                maxLength={8}
                autoComplete="off"
                autoFocus
                className="text-center font-mono text-2xl tracking-[0.4em] uppercase"
              />
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={!codeInput.trim()}>
              Continue
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  if (loading) return <PageSpinner label="Finding room" />;

  const join = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api(`/api/rooms/${code}/join`, { method: 'POST', body: { nickname: nickname.trim(), ...(user ? {} : { avatar }) }, room: code });
      store.setRoomToken(code, res.roomToken);
      store.setNickname(nickname.trim());
      if (!user) store.setGuestAvatar(avatar);
      navigate(`/room/${code}`, { replace: true });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const host = room?.members.find((m) => m.isHost);
  const joinClosed = room && room.status !== 'lobby';
  const cat = room && CATEGORY[room.category];

  return (
    <div className="mx-auto max-w-md pt-6">
      <Card className="space-y-5 p-8">
        {room ? (
          <>
            <div className="text-center">
              <div className="mb-2 text-5xl" aria-hidden="true">
                {cat.emoji}
              </div>
              <h1 className="text-heading">
                {host ? `${host.nickname} invited you` : 'You’re invited'}
              </h1>
              <p className="text-label-3">
                Room <span className="font-mono font-bold tracking-widest">{room.code}</span> · {cat.label} ·{' '}
                {room.members.length} {room.members.length === 1 ? 'person' : 'people'} in
              </p>
            </div>
            {joinClosed ? (
              <>
                <ErrorBox>{room.status === 'swiping' ? 'This round has already started.' : 'This round has already ended.'}</ErrorBox>
                {room.nextRoomCode && (
                  <Button className="w-full" onClick={() => navigate(`/join/${room.nextRoomCode}`)}>
                    Join the next round
                  </Button>
                )}
              </>
            ) : (
              <form onSubmit={join} className="space-y-4">
                <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:gap-4 sm:text-left">
                  <AvatarFace
                    avatar={user ? user.avatar : avatar}
                    title={user ? 'Your avatar' : 'Your avatar for this room'}
                    className="h-20 w-20 shrink-0 rounded-full ring-2 ring-line"
                  />
                  {user ? (
                    <p className="text-sm text-label-3">
                      Your friends will see the avatar from your{' '}
                      <Link to="/profile" className="font-semibold text-pickle-700 hover:underline">
                        profile
                      </Link>
                      .
                    </p>
                  ) : (
                    <div className="flex min-w-0 flex-wrap justify-center gap-2">
                      <Button type="button" variant="secondary" size="sm" onClick={() => setAvatar(randomAvatar())}>
                        <Icon name="shuffle" />
                        Surprise me
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        aria-expanded={customizing}
                        aria-controls="guest-avatar-maker"
                        onClick={() => setCustomizing((v) => !v)}
                      >
                        {customizing ? 'Done' : 'Customize'}
                      </Button>
                    </div>
                  )}
                </div>
                {!user && customizing && (
                  <div id="guest-avatar-maker" className="rounded-2xl border border-line p-4">
                    <AvatarMaker avatar={avatar} onChange={setAvatar} name={nickname || 'Your'} compact />
                  </div>
                )}
                <Field label="Your nickname" id="nickname" hint={user ? undefined : 'No account needed. Your friends will see this name.'}>
                  <Input
                    id="nickname"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={20}
                    autoComplete="nickname"
                    autoFocus
                    required
                  />
                </Field>
                <ErrorBox>{error}</ErrorBox>
                <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!nickname.trim()}>
                  Join room
                </Button>
              </form>
            )}
          </>
        ) : (
          <>
            <ErrorBox>{error || 'Room not found.'}</ErrorBox>
            <Link to="/join" className="block text-center font-semibold text-pickle-700 hover:underline">
              Try another code
            </Link>
          </>
        )}
      </Card>
    </div>
  );
}
