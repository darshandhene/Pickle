import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { SOCKET_URL, api, store } from '../../lib/api.js';
import { useToast } from '../../lib/toast.jsx';

/**
 * Loads a room, keeps it live over Socket.IO, and exposes actions.
 * Swipes are optimistic: the card leaves at once and comes back only if the
 * server rejects it.
 */
export function useRoom(code) {
  const navigate = useNavigate();
  const toast = useToast();
  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState([]);
  const [connected, setConnected] = useState(true);
  const seq = useRef(0);
  const applied = useRef(0);

  const apply = useCallback((res, mySeq) => {
    if (res.room) setRoom(res.room);
    if (res.me && mySeq >= applied.current) {
      applied.current = mySeq;
      setMe(res.me);
    }
  }, []);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    setRoom(null);
    setMe(null);
    setPending([]);
    setError('');
    api(`/api/rooms/${code}`, { room: code })
      .then((res) => {
        if (cancelled) return;
        if (!res.me) {
          navigate(`/join/${code}`, { replace: true });
          return;
        }
        apply(res, ++seq.current);
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [code, navigate, apply]);

  // Live updates
  useEffect(() => {
    const token = store.roomToken(code);
    if (!token) return undefined;
    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    const subscribe = () =>
      socket.emit('room:subscribe', { code, token }, (ack) => {
        if (ack?.ok) {
          setConnected(true);
          setRoom(ack.room);
        }
      });
    socket.on('connect', subscribe);
    socket.on('disconnect', () => setConnected(false));
    socket.on('room:state', (state) => state.code === code && setRoom(state));
    socket.on('room:rematch', async ({ code: next }) => {
      try {
        if (!store.roomToken(next)) {
          const res = await api(`/api/rooms/${next}/join`, { method: 'POST', body: { nickname: store.nickname() || undefined } });
          store.setRoomToken(next, res.roomToken);
        }
        toast('New round! Same group, fresh deck.');
        navigate(`/room/${next}`);
      } catch {
        navigate(`/join/${next}`);
      }
    });
    return () => {
      socket.disconnect();
    };
  }, [code, navigate, toast]);

  const act = useCallback(
    async (path, body) => {
      const mySeq = ++seq.current;
      try {
        const res = await api(`/api/rooms/${code}${path}`, { method: 'POST', body, room: code });
        apply(res, mySeq);
        return res;
      } catch (err) {
        toast(err.message, 'error');
        // Resync in case we were out of date.
        api(`/api/rooms/${code}`, { room: code }).then((r) => apply(r, ++seq.current)).catch(() => {});
        return null;
      }
    },
    [code, apply, toast],
  );

  const refresh = useCallback(() => {
    const mySeq = ++seq.current;
    return api(`/api/rooms/${code}`, { room: code }).then((r) => apply(r, mySeq)).catch(() => {});
  }, [code, apply]);

  const swipe = useCallback(
    async (option, value) => {
      setPending((p) => [...p, { optionId: option.id, value }]);
      await act('/swipes', { optionId: option.id, value });
      setPending((p) => p.filter((x) => x.optionId !== option.id));
    },
    [act],
  );

  const derived = useMemo(() => {
    if (!room || !me) return null;
    const swipes = [...me.swipes, ...pending.filter((p) => !me.swipes.some((s) => s.optionId === p.optionId))];
    const vetoed = new Set([...room.vetoed, ...swipes.filter((s) => s.value === 'veto').map((s) => s.optionId)]);
    const swiped = new Set(swipes.map((s) => s.optionId));
    const remaining = room.options.filter((o) => !vetoed.has(o.id) && !swiped.has(o.id));
    const deckTotal = room.options.filter((o) => !vetoed.has(o.id) || swiped.has(o.id)).length;
    return {
      remaining,
      deckTotal,
      superUsed: swipes.some((s) => s.value === 'super'),
      vetoUsed: swipes.some((s) => s.value === 'veto'),
      canUndo: me.swipes.length > 0 && pending.length === 0,
      isHost: room.hostMemberId === me.id,
      optionById: (id) => room.options.find((o) => o.id === id),
    };
  }, [room, me, pending]);

  const leave = useCallback(async () => {
    await act('/leave');
    store.clearRoomToken(code);
    navigate('/');
  }, [act, code, navigate]);

  // Undo says what it gave back, so people know a spent Super Like or Veto is theirs again.
  const undo = useCallback(async () => {
    const last = me?.swipes?.at(-1)?.value;
    const res = await act('/undo');
    if (!res) return;
    toast(last === 'veto' ? 'Undone. Your Veto is back.' : last === 'super' ? 'Undone. Your Super Like is back.' : 'Swipe undone.');
  }, [act, me, toast]);

  return { room, me, error, connected, derived, act, swipe, undo, leave, refresh };
}
