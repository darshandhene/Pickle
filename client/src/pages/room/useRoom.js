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
/**
 * Each person swipes the same cards in their own random order. The order is
 * seeded by the room and the person, so a reload or reconnect keeps it.
 */
function personalOrder(options, seedText) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...options];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function useRoom(code) {
  const navigate = useNavigate();
  const toast = useToast();
  const [room, setRoom] = useState(null);
  const [privateSnapshot, setPrivateSnapshot] = useState(null);
  const me = privateSnapshot?.me ?? null;
  const [error, setError] = useState('');
  const [pending, setPending] = useState([]);
  const undoInFlight = useRef(false);
  const [undoing, setUndoing] = useState(false);
  const [connected, setConnected] = useState(false);

  const rejoin = useCallback(() => {
    store.clearRoomToken(code);
    navigate(`/join/${code}`, { replace: true });
  }, [code, navigate]);

  const applyRoom = useCallback((snapshot) => {
    if (snapshot?.code !== code) return;
    setRoom((current) => !current || snapshot.revision >= current.revision ? snapshot : current);
  }, [code]);

  const apply = useCallback(({ room: snapshot, me: member }) => {
    applyRoom(snapshot);
    if (!member || snapshot?.code !== code) return;
    setPrivateSnapshot((current) =>
      !current || snapshot.revision >= current.revision ? { revision: snapshot.revision, me: member } : current,
    );
  }, [applyRoom, code]);

  const refresh = useCallback(async () => {
    const response = await api(`/api/rooms/${code}`, { room: code }).catch(() => null);
    if (!response) return;
    if (response.me) apply(response);
    else rejoin();
  }, [code, apply, rejoin]);

  // REST is also usable while Socket.IO is reconnecting.
  useEffect(() => {
    let cancelled = false;
    api(`/api/rooms/${code}`, { room: code })
      .then((res) => {
        if (cancelled) return;
        if (res.me) apply(res);
        else rejoin();
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [code, apply, rejoin]);

  const joinNextRound = useCallback(async (next) => {
    try {
      if (!store.roomToken(next)) {
        const res = await api(`/api/rooms/${next}/join`, {
          method: 'POST',
          room: code,
          body: { nickname: store.nickname() || undefined },
        });
        store.setRoomToken(next, res.roomToken);
      }
      navigate(`/room/${next}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  }, [code, navigate, toast]);

  useEffect(() => {
    const token = store.roomToken(code);
    if (!token) return undefined;

    const socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
    let stopped = false;
    let retry;
    const subscribe = () => {
      socket.timeout(5000).emit('room:subscribe', { code, token }, (err, ack) => {
        if (stopped || !socket.connected) return;
        if (ack?.rejoin) {
          rejoin();
        } else if (!err && ack?.ok) {
          apply(ack);
          setConnected(true);
          setError('');
        } else {
          retry = setTimeout(subscribe, 1000);
        }
      });
    };
    socket.on('connect', subscribe);
    socket.on('disconnect', () => {
      clearTimeout(retry);
      setConnected(false);
    });
    socket.on('room:state', applyRoom);
    socket.on('room:left', (event) => {
      if (event.code !== code) return;
      store.clearRoomToken(code);
      navigate('/', { replace: true });
    });
    socket.on('room:rematch', ({ code: next }) => {
      if (!stopped) void joinNextRound(next);
    });
    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [code, navigate, apply, applyRoom, rejoin, joinNextRound]);

  const act = useCallback(
    async (path, body) => {
      try {
        const res = await api(`/api/rooms/${code}${path}`, { method: 'POST', body, room: code });
        apply(res);
        return res;
      } catch (err) {
        toast(err.message, 'error');
        void refresh();
        return null;
      }
    },
    [code, apply, toast, refresh],
  );

  const rematch = useCallback(async (mode) => {
    const res = await act('/rematch', { mode });
    if (res) {
      store.setRoomToken(res.room.code, res.roomToken);
      navigate(`/room/${res.room.code}`);
    }
  }, [act, navigate]);

  const swipe = useCallback(
    async (optionId, value) => {
      setPending((p) => [...p, { optionId, value }]);
      await act('/swipes', { optionId, value });
      setPending((p) => p.filter((x) => x.optionId !== optionId));
    },
    [act],
  );

  const options = room?.options;
  const meId = me?.id;
  const myOrder = useMemo(() => (options && meId ? personalOrder(options, `${code}:${meId}`) : []), [options, meId, code]);

  const derived = useMemo(() => {
    if (!room || !me) return null;
    const swipes = [...me.swipes, ...pending.filter((p) => !me.swipes.some((s) => s.optionId === p.optionId))];
    const vetoed = new Set([...room.vetoed, ...swipes.filter((s) => s.value === 'veto').map((s) => s.optionId)]);
    const swiped = new Set(swipes.map((s) => s.optionId));
    const remaining = myOrder.filter((o) => !vetoed.has(o.id) && !swiped.has(o.id));
    const deckTotal = room.options.filter((o) => !vetoed.has(o.id) || swiped.has(o.id)).length;
    return {
      remaining,
      deckTotal,
      superUsed: swipes.some((s) => s.value === 'super'),
      vetoUsed: swipes.some((s) => s.value === 'veto'),
      canUndo: me.swipes.length > 0 && pending.length === 0 && !undoing,
      isHost: room.hostMemberId === me.id,
      optionById: (id) => room.options.find((o) => o.id === id),
    };
  }, [room, me, pending, myOrder, undoing]);

  const leave = useCallback(async () => {
    if (await act('/leave')) {
      store.clearRoomToken(code);
      navigate('/', { replace: true });
    }
  }, [act, code, navigate]);

  // Undo says what it gave back, so people know a spent Super Like or Veto is theirs again.
  const undo = useCallback(async () => {
    const last = me?.swipes?.at(-1);
    if (undoInFlight.current || pending.length || !last?.voteId) return;
    undoInFlight.current = true;
    setUndoing(true);
    try {
      const res = await act('/undo', { voteId: last.voteId });
      if (res?.undoneVoteId !== last.voteId) return;
      toast(last.value === 'veto' ? 'Undone. Your Veto is back.' : last.value === 'super' ? 'Undone. Your Super Like is back.' : 'Swipe undone.');
    } finally {
      undoInFlight.current = false;
      setUndoing(false);
    }
  }, [act, me, pending.length, toast]);

  return { room, me, error, connected, derived, act, swipe, undo, leave, refresh, rematch, joinNextRound };
}
