import { Server } from 'socket.io';
import { config } from './config.js';
import { verifyRoomToken } from './middleware/auth.js';
import { Room } from './models/Room.js';
import { privateState, publicRoom, withRoomLock } from './services/roomLogic.js';

const memberChannel = (code, memberId) => `member:${code}:${memberId}`;

export async function revokeRoomMembership(io, code, memberId) {
  if (!io) return;
  const channel = memberChannel(code, memberId);
  const clients = io.in(channel);
  clients.emit('room:left', { code });
  await clients.socketsLeave(code);
  await clients.socketsLeave(channel);
}

/**
 * Room subscriptions receive shared snapshots. Only the subscriber receives
 * their private state in the acknowledgement. All writes go through REST.
 */
export function setupSocket(httpServer) {
  const io = new Server(httpServer, { cors: { origin: config.clientOrigins } });

  io.on('connection', (socket) => {
    const leaveSubscription = async () => {
      for (const channel of socket.rooms) {
        if (channel !== socket.id) await socket.leave(channel);
      }
    };

    socket.on('room:subscribe', async (request, ack) => {
      if (typeof ack !== 'function') return;
      const { code, token } = request || {};
      let payload;
      try {
        payload = verifyRoomToken(String(token || ''));
      } catch {
        ack({ ok: false, rejoin: true });
        return;
      }
      if (payload.r !== code) {
        ack({ ok: false, rejoin: true });
        return;
      }
      try {
        await withRoomLock(code, async () => {
          const room = await Room.findOne({ code });
          const me = room && privateState(room, payload.m);
          if (!me) {
            ack({ ok: false, rejoin: true });
            return;
          }
          if (!socket.connected) return;
          await leaveSubscription();
          if (!socket.connected) return;
          await socket.join([code, memberChannel(code, me.id)]);
          ack({ ok: true, room: publicRoom(room), me });
        });
      } catch {
        ack({ ok: false, error: 'Could not connect to this room.' });
      }
    });

    socket.on('room:unsubscribe', leaveSubscription);
  });

  return io;
}
